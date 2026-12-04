import logging
from datetime import timedelta

import numpy as np
import pandas as pd
from django.db import DatabaseError
from django.utils import timezone
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import LinearRegression

from ..models import MovimientoInventario, Producto

logger = logging.getLogger(__name__)

DIAS_SEMANA_ES = {
    0: "Lunes",
    1: "Martes",
    2: "Miércoles",
    3: "Jueves",
    4: "Viernes",
    5: "Sábado",
    6: "Domingo",
}


def _obtener_fecha_movimiento(mov):
    for attr in ("creado_en", "fecha", "fecha_creacion", "timestamp"):
        val = getattr(mov, attr, None)
        if val is not None:
            if hasattr(val, "astimezone"):
                try:
                    return timezone.localtime(val)
                except Exception:
                    return val
            return val
    return timezone.now()


def _predecir_demanda_semanal(series_semanal):
    try:
        y = np.asarray(series_semanal, dtype=float)
        if len(y) == 0:
            return 0.0
        if len(y) == 1:
            return max(0.0, float(y[0]))

        X = np.arange(len(y), dtype=float).reshape(-1, 1)
        modelo = LinearRegression()
        modelo.fit(X, y)
        pred_siguiente = float(modelo.predict([[float(len(y))]])[0])
        promedio_reciente = float(np.mean(y[-4:]))

        estimacion = 0.5 * pred_siguiente + 0.5 * promedio_reciente
        return max(0.0, round(estimacion, 2))
    except Exception as exc:
        logger.warning("Fallback en predicción semanal ML: %s", exc)
        return max(
            0.0,
            round(float(np.mean(series_semanal)) if len(series_semanal) else 0.0, 2),
        )


def _detectar_anomalias_diarias(grp_diario):
    """
    Usa IsolationForest sobre (unidades, movimientos) por día para detectar picos atípicos.
    """
    anomalias = []
    try:
        if grp_diario is None or len(grp_diario) < 5:
            return anomalias

        X = grp_diario[["unidades", "movimientos"]].to_numpy(dtype=float)
        media_unidades = float(np.mean(X[:, 0]))
        iso = IsolationForest(contamination=0.15, random_state=42)
        pred = iso.fit_predict(X)

        for idx, (_, row) in enumerate(grp_diario.iterrows()):
            unidades = int(row["unidades"])
            if pred[idx] == -1 and unidades > media_unidades:
                anomalias.append(
                    {
                        "fecha": str(row["fecha_str"]),
                        "unidades": unidades,
                        "movimientos": int(row["movimientos"]),
                    }
                )
        anomalias.sort(key=lambda x: x["unidades"], reverse=True)
        return anomalias[:5]
    except Exception as exc:
        logger.warning("No se pudo ejecutar IsolationForest en anomalías diarias: %s", exc)
        return []


def analizar_rotacion_y_fechas_ml(dias_ventana=180, top_n=10):
    try:
        dias_ventana = max(7, min(int(dias_ventana or 180), 730))
        top_n = max(1, min(int(top_n or 10), 50))
    except (ValueError, TypeError):
        dias_ventana = 180
        top_n = 10

    try:
        ahora = timezone.localtime(timezone.now())
        fecha_inicio = ahora - timedelta(days=dias_ventana)

        total_productos_activos = Producto.objects.filter(activo=True).count()
        total_sin_stock = Producto.objects.filter(
            activo=True, stock_actual__isnull=False, stock_actual__lte=0
        ).count()

        movimientos_qs = (
            MovimientoInventario.objects.select_related("producto")
            .filter(tipo="SALIDA")
            .order_by("id")
        )

        registros = []
        for mov in movimientos_qs:
            try:
                dt = _obtener_fecha_movimiento(mov)
                if dt < fecha_inicio:
                    continue
                prod = mov.producto
                if not prod:
                    continue
                cant = int(mov.cantidad or 0)
                if cant <= 0:
                    continue

                ot_limpia = str(mov.orden_trabajo or "").strip()
                marca_limpia = str(prod.marca or "").strip() or "SIN MARCA"

                registros.append(
                    {
                        "fecha_hora": dt,
                        "fecha_str": dt.strftime("%Y-%m-%d"),
                        "dia_semana_num": dt.weekday(),
                        "dia_semana": DIAS_SEMANA_ES.get(dt.weekday(), str(dt.weekday())),
                        "mes_str": dt.strftime("%Y-%m"),
                        "semana_iso": f"{dt.isocalendar().year}-W{dt.isocalendar().week:02d}",
                        "producto_id": prod.id,
                        "codigo": prod.codigo or "",
                        "marca": marca_limpia,
                        "detalle": prod.detalle or "",
                        "ubicacion": prod.ubicacion or "",
                        "stock_actual": int(prod.stock_actual or 0),
                        "stock_minimo": int(prod.stock_minimo or 0),
                        "cantidad": cant,
                        "orden_trabajo": ot_limpia,
                    }
                )
            except Exception as exc_row:
                logger.warning(
                    "Fila omitida en análisis ML (movimiento #%s): %s",
                    getattr(mov, "id", "?"),
                    exc_row,
                )
                continue

        if not registros:
            return {
                "ok": True,
                "ventana_dias": dias_ventana,
                "total_salidas_unidades": 0,
                "total_eventos_salida": 0,
                "resumen_catalogo": {
                    "productos_activos": total_productos_activos,
                    "sin_stock": total_sin_stock,
                },
                "top_productos": [],
                "top_marcas": [],
                "top_ots": [],
                "por_dia_semana": [
                    {
                        "dia_num": k,
                        "dia": v,
                        "unidades": 0,
                        "movimientos": 0,
                        "porcentaje": 0.0,
                    }
                    for k, v in DIAS_SEMANA_ES.items()
                ],
                "fechas_peak": [],
                "meses_peak": [],
                "anomalias_fechas": [],
                "recomendaciones": [
                    f"No se registran salidas en los últimos {dias_ventana} días para entrenar la proyección ML.",
                    f"Actualmente hay {total_sin_stock} repuesto(s) en stock 0 de un total de {total_productos_activos} activos.",
                ],
            }

        df = pd.DataFrame(registros)
        total_unidades = int(df["cantidad"].sum())
        total_eventos = int(len(df))
        semanas_ventana = max(dias_ventana / 7.0, 1.0)

        # 1. Días de la semana
        grp_dia = (
            df.groupby(["dia_semana_num", "dia_semana"], as_index=False)
            .agg(unidades=("cantidad", "sum"), movimientos=("cantidad", "count"))
            .sort_values("dia_semana_num")
        )
        por_dia_semana = []
        for _, row in grp_dia.iterrows():
            pct = (
                round((float(row["unidades"]) / total_unidades) * 100, 1)
                if total_unidades
                else 0.0
            )
            por_dia_semana.append(
                {
                    "dia_num": int(row["dia_semana_num"]),
                    "dia": str(row["dia_semana"]),
                    "unidades": int(row["unidades"]),
                    "movimientos": int(row["movimientos"]),
                    "porcentaje": pct,
                }
            )
        dia_top = (
            max(por_dia_semana, key=lambda x: x["unidades"])
            if por_dia_semana
            else None
        )

        # 2. Fechas exactas + anomalías IsolationForest
        grp_fecha_all = (
            df.groupby("fecha_str", as_index=False)
            .agg(unidades=("cantidad", "sum"), movimientos=("cantidad", "count"))
            .sort_values(["unidades", "movimientos"], ascending=[False, False])
        )
        fechas_peak = [
            {
                "fecha": str(r["fecha_str"]),
                "unidades": int(r["unidades"]),
                "movimientos": int(r["movimientos"]),
            }
            for _, r in grp_fecha_all.head(5).iterrows()
        ]
        anomalias_fechas = _detectar_anomalias_diarias(grp_fecha_all)

        # 3. Meses
        grp_mes = (
            df.groupby("mes_str", as_index=False)
            .agg(unidades=("cantidad", "sum"), movimientos=("cantidad", "count"))
            .sort_values("unidades", ascending=False)
        )
        meses_peak = [
            {
                "mes": str(r["mes_str"]),
                "unidades": int(r["unidades"]),
                "movimientos": int(r["movimientos"]),
            }
            for _, r in grp_mes.iterrows()
        ]
        mes_top = meses_peak[0] if meses_peak else None

        # 4. Top Marcas
        grp_marca = (
            df.groupby("marca", as_index=False)
            .agg(unidades=("cantidad", "sum"), movimientos=("cantidad", "count"))
            .sort_values(["unidades", "movimientos"], ascending=[False, False])
            .head(top_n)
        )
        top_marcas = [
            {
                "marca": str(r["marca"]),
                "unidades": int(r["unidades"]),
                "movimientos": int(r["movimientos"]),
            }
            for _, r in grp_marca.iterrows()
        ]

        # 5. Top Órdenes de Trabajo (OT)
        df_ot = df[df["orden_trabajo"] != ""]
        if len(df_ot) > 0:
            grp_ot = (
                df_ot.groupby("orden_trabajo", as_index=False)
                .agg(unidades=("cantidad", "sum"), movimientos=("cantidad", "count"))
                .sort_values(["unidades", "movimientos"], ascending=[False, False])
                .head(top_n)
            )
            top_ots = [
                {
                    "orden_trabajo": str(r["orden_trabajo"]),
                    "unidades": int(r["unidades"]),
                    "movimientos": int(r["movimientos"]),
                }
                for _, r in grp_ot.iterrows()
            ]
        else:
            top_ots = []

        # 6. Top Productos + ML
        top_productos = []
        agrupado_prod = (
            df.groupby("producto_id", as_index=False)
            .agg(
                codigo=("codigo", "first"),
                marca=("marca", "first"),
                detalle=("detalle", "first"),
                ubicacion=("ubicacion", "first"),
                stock_actual=("stock_actual", "last"),
                stock_minimo=("stock_minimo", "last"),
                unidades_salidas=("cantidad", "sum"),
                veces_retirado=("cantidad", "count"),
            )
            .sort_values(["unidades_salidas", "veces_retirado"], ascending=[False, False])
            .head(top_n)
        )

        for _, prow in agrupado_prod.iterrows():
            pid = int(prow["producto_id"])
            df_p = df[df["producto_id"] == pid]

            serie_sem = (
                df_p.groupby("semana_iso", as_index=False)["cantidad"]
                .sum()
                .sort_values("semana_iso")["cantidad"]
                .tolist()
            )
            demanda_sem_ml = _predecir_demanda_semanal(serie_sem)
            demanda_diaria = demanda_sem_ml / 7.0
            stock_act = int(prow["stock_actual"] or 0)

            if stock_act <= 0:
                dias_cobertura = 0
                alerta_ml = "SIN STOCK"
            elif demanda_diaria > 0:
                dias_cobertura = int(round(stock_act / demanda_diaria))
                alerta_ml = "CRÍTICO (<= 7d)" if dias_cobertura <= 7 else "NORMAL"
            else:
                dias_cobertura = None
                alerta_ml = "BAJA FRECUENCIA"

            top_productos.append(
                {
                    "producto_id": pid,
                    "codigo": str(prow["codigo"]),
                    "marca": str(prow["marca"]),
                    "detalle": str(prow["detalle"]),
                    "ubicacion": str(prow["ubicacion"]),
                    "stock_actual": stock_act,
                    "stock_minimo": int(prow["stock_minimo"] or 0),
                    "unidades_salidas": int(prow["unidades_salidas"]),
                    "veces_retirado": int(prow["veces_retirado"]),
                    "promedio_semanal": round(
                        float(prow["unidades_salidas"]) / semanas_ventana, 2
                    ),
                    "demanda_estimada_prox_semana": demanda_sem_ml,
                    "dias_cobertura_estimados": dias_cobertura,
                    "alerta_ml": alerta_ml,
                }
            )

        # 7. Indicaciones automáticas
        recomendaciones = []
        if dia_top and dia_top["unidades"] > 0:
            recomendaciones.append(
                f"Mayor actividad semanal: el día {dia_top['dia']} concentra {dia_top['unidades']} unidades salidas ({dia_top['porcentaje']}% del total)."
            )
        if mes_top:
            recomendaciones.append(
                f"Mes de mayor salida en el período: {mes_top['mes']} con {mes_top['unidades']} unidades ({mes_top['movimientos']} movimientos)."
            )
        if fechas_peak:
            f0 = fechas_peak[0]
            recomendaciones.append(
                f"Fecha peak puntual: el {f0['fecha']} se registraron {f0['unidades']} unidades en {f0['movimientos']} salida(s)."
            )
        if anomalias_fechas:
            a0 = anomalias_fechas[0]
            recomendaciones.append(
                f"Pico atípico detectado (IsolationForest): {a0['fecha']} con {a0['unidades']} unidades en {a0['movimientos']} movimiento(s)."
            )
        if top_marcas:
            m0 = top_marcas[0]
            recomendaciones.append(
                f"Marca con mayor rotación: {m0['marca']} ({m0['unidades']} unidades salidas en {m0['movimientos']} movimiento(s))."
            )
        if top_productos:
            p0 = top_productos[0]
            recomendaciones.append(
                f"Repuesto con mayor salida: [{p0['codigo']}] {p0['detalle']} ({p0['unidades_salidas']} unid. en {dias_ventana} días; proyección próxima semana: {p0['demanda_estimada_prox_semana']} unid.)."
            )

        criticos = [
            p
            for p in top_productos
            if p["alerta_ml"] in ("SIN STOCK", "CRÍTICO (<= 7d)")
        ]
        if criticos:
            nombres_crit = ", ".join(
                f"{c['codigo']} ({c['alerta_ml']})" for c in criticos[:3]
            )
            recomendaciones.append(
                f"Atención de reposición ML: {len(criticos)} repuesto(s) de alta rotación requieren revisión pronta: {nombres_crit}."
            )

        return {
            "ok": True,
            "ventana_dias": dias_ventana,
            "total_salidas_unidades": total_unidades,
            "total_eventos_salida": total_eventos,
            "resumen_catalogo": {
                "productos_activos": total_productos_activos,
                "sin_stock": total_sin_stock,
            },
            "top_productos": top_productos,
            "top_marcas": top_marcas,
            "top_ots": top_ots,
            "por_dia_semana": por_dia_semana,
            "fechas_peak": fechas_peak,
            "meses_peak": meses_peak,
            "anomalias_fechas": anomalias_fechas,
            "recomendaciones": recomendaciones,
        }

    except DatabaseError as exc:
        logger.exception("Error de base de datos en analizar_rotacion_y_fechas_ml: %s", exc)
        raise
    except Exception as exc:
        logger.exception("Error inesperado en analizar_rotacion_y_fechas_ml: %s", exc)
        raise