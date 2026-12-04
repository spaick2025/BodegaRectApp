import logging
import re
from django.db import DatabaseError, transaction
from django.db.models import F, Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    DetalleTomaInventario,
    ItemPedidoFaltante,
    MovimientoInventario,
    PedidoFaltante,
    Producto,
    TomaInventario,
)
from .serializers import (
    MovimientoInventarioSerializer,
    PedidoFaltanteSerializer,
    ProductoSerializer,
    TomaInventarioSerializer,
)
from .services.drive_csv import sincronizar_csv_google_drive
from .services.ml_analisis import analizar_rotacion_y_fechas_ml

logger = logging.getLogger(__name__)

STOPWORDS_BUSQUEDA = {
    'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas',
    'y', 'o', 'en', 'con', 'por', 'para', 'a', 'al',
}


def _es_usuario_admin(user):
    if not user or not user.is_authenticated:
        return False
    try:
        return bool(
            user.is_staff
            or user.is_superuser
            or user.groups.filter(name__iexact='ADMIN').exists()
            or user.groups.filter(name__iexact='ADMINISTRADOR').exists()
        )
    except Exception:
        return bool(user.is_staff or user.is_superuser)


def _intentar_sincronizar_drive():
    try:
        sincronizar_csv_google_drive()
        return True, None
    except Exception as exc:
        logger.exception("Error al sincronizar CSV con Google Drive: %s", exc)
        return False, str(exc)


def _buscar_producto_tolerante(codigo, lock=False):
    try:
        codigo_limpio = str(codigo or '').strip()
        if not codigo_limpio:
            return None

        qs_base = Producto.objects.filter(activo=True)
        if lock:
            qs_base = qs_base.select_for_update()

        prod = qs_base.filter(
            Q(codigo__iexact=codigo_limpio) | Q(codigo_barras__iexact=codigo_limpio)
        ).first()
        if prod:
            return prod

        sin_ceros = codigo_limpio.lstrip('0')
        if not sin_ceros:
            return None

        candidatos = (
            Producto.objects.filter(activo=True)
            .filter(Q(codigo__icontains=sin_ceros) | Q(codigo_barras__icontains=sin_ceros))
            .only('id', 'codigo', 'codigo_barras')
        )
        for candidato in candidatos:
            c_cod = (candidato.codigo or '').strip().lstrip('0')
            c_bar = (candidato.codigo_barras or '').strip().lstrip('0')
            if sin_ceros in (c_cod, c_bar):
                return qs_base.filter(pk=candidato.pk).first()
        return None
    except DatabaseError as exc:
        logger.exception("Error de BD en _buscar_producto_tolerante para código '%s': %s", codigo, exc)
        raise
    except Exception as exc:
        logger.exception("Error inesperado en _buscar_producto_tolerante para código '%s': %s", codigo, exc)
        raise


class ProductoViewSet(viewsets.ModelViewSet):
    queryset = Producto.objects.filter(activo=True)
    serializer_class = ProductoSerializer

    def get_queryset(self):
        try:
            qs = Producto.objects.filter(activo=True)
            q = self.request.query_params.get('q', '').strip()
            ubicacion = self.request.query_params.get('ubicacion', '').strip()
            bajo_stock = self.request.query_params.get('bajo_stock', '').strip().lower()

            if q:
                tokens_limpios = [
                    re.sub(r'^[^\w]+|[^\w]+$', '', palabra).strip()
                    for palabra in q.split()
                ]
                tokens_limpios = [t for t in tokens_limpios if t]

                palabras_utiles = [
                    t for t in tokens_limpios if t.lower() not in STOPWORDS_BUSQUEDA
                ]
                palabras_a_filtrar = palabras_utiles if palabras_utiles else tokens_limpios

                for palabra in palabras_a_filtrar:
                    filtro_palabra = (
                        Q(codigo__icontains=palabra)
                        | Q(codigo_barras__icontains=palabra)
                        | Q(marca__icontains=palabra)
                        | Q(detalle__icontains=palabra)
                        | Q(ubicacion__icontains=palabra)
                    )
                    palabra_sin_ceros = palabra.lstrip('0')
                    if palabra_sin_ceros and palabra_sin_ceros != palabra:
                        filtro_palabra |= (
                            Q(codigo__icontains=palabra_sin_ceros)
                            | Q(codigo_barras__icontains=palabra_sin_ceros)
                        )
                    qs = qs.filter(filtro_palabra)

            if ubicacion:
                qs = qs.filter(ubicacion__iexact=ubicacion)

            if bajo_stock in ('1', 'true', 'yes'):
                qs = qs.filter(stock_actual__lte=F('stock_minimo'))

            return qs.order_by('detalle', 'codigo')

        except DatabaseError as exc:
            logger.exception("Error de base de datos en ProductoViewSet.get_queryset: %s", exc)
            raise ValidationError({'error': 'No se pudo consultar el catálogo en la base de datos.'})
        except Exception as exc:
            logger.exception("Error inesperado en ProductoViewSet.get_queryset: %s", exc)
            raise ValidationError({'error': 'Error al procesar los parámetros de búsqueda.'})

    @action(detail=False, methods=['get'])
    def ubicaciones(self, request):
        try:
            lista = (
                Producto.objects.filter(activo=True)
                .exclude(ubicacion__isnull=True)
                .exclude(ubicacion__exact='')
                .values_list('ubicacion', flat=True)
                .distinct()
                .order_by('ubicacion')
            )
            limpias = sorted({str(u).strip().upper() for u in lista if str(u).strip()})
            return Response({'ubicaciones': limpias})
        except DatabaseError as exc:
            logger.exception("Error de BD al obtener ubicaciones: %s", exc)
            return Response(
                {'error': 'No se pudieron obtener las ubicaciones desde la base de datos.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        except Exception as exc:
            logger.exception("Error inesperado al obtener ubicaciones: %s", exc)
            return Response(
                {'error': 'Error inesperado al consultar ubicaciones.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    @action(detail=False, methods=['post'])
    def sincronizar_drive(self, request):
        try:
            info = sincronizar_csv_google_drive()
            return Response(
                {
                    'ok': True,
                    'mensaje': 'Stock actualizado en Google Drive para consultabodega.netlify.app.',
                    'archivo': info,
                },
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            logger.exception("Error en sincronizar_drive: %s", exc)
            return Response(
                {'ok': False, 'error': str(exc)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    @action(detail=False, methods=['post'])
    @transaction.atomic
    def escanear(self, request):
        codigo = str(request.data.get('codigo', '')).strip()
        modo = str(request.data.get('modo') or request.data.get('tipo') or 'INGRESO').upper().strip()
        orden_trabajo = str(request.data.get('orden_trabajo', '')).strip()
        observacion = str(request.data.get('observacion', '')).strip()

        if not codigo:
            return Response({'error': 'Código vacío'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            cantidad = int(request.data.get('cantidad', 1))
        except (ValueError, TypeError):
            return Response(
                {'error': 'La cantidad debe ser un número entero válido.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if cantidad <= 0:
            return Response(
                {'error': 'La cantidad debe ser mayor a 0.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if modo not in ('INGRESO', 'SALIDA'):
            return Response(
                {'error': 'Modo inválido. Use INGRESO o SALIDA.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            producto = _buscar_producto_tolerante(codigo, lock=True)

            if not producto:
                return Response(
                    {
                        'encontrado': False,
                        'codigo': codigo,
                        'mensaje': f"El código ingresado ('{codigo}') no se encuentra registrado.",
                    },
                    status=status.HTTP_200_OK,
                )

            stock_anterior = int(producto.stock_actual or 0)
            if modo == 'SALIDA' and stock_anterior < cantidad:
                return Response(
                    {'error': f'Stock insuficiente. Disponible: {stock_anterior}'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            stock_nuevo = stock_anterior + cantidad if modo == 'INGRESO' else stock_anterior - cantidad
            producto.stock_actual = stock_nuevo
            producto.save(update_fields=['stock_actual', 'actualizado_en'])

            MovimientoInventario.objects.create(
                producto=producto,
                tipo=modo,
                cantidad=cantidad,
                stock_anterior=stock_anterior,
                stock_nuevo=stock_nuevo,
                orden_trabajo=orden_trabajo or None,
                observacion=observacion or None,
                usuario=request.user if request.user.is_authenticated else None,
            )

            return Response(
                {
                    'encontrado': True,
                    'producto': ProductoSerializer(producto).data,
                },
                status=status.HTTP_200_OK,
            )
        except DatabaseError as exc:
            logger.exception("Error de BD en ProductoViewSet.escanear: %s", exc)
            return Response(
                {'error': 'Error de base de datos al registrar el movimiento.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        except Exception as exc:
            logger.exception("Error inesperado en ProductoViewSet.escanear: %s", exc)
            return Response(
                {'error': 'Ocurrió un error inesperado al procesar el escaneo.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class MovimientoInventarioViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = MovimientoInventario.objects.select_related('producto', 'usuario').all()
    serializer_class = MovimientoInventarioSerializer


class TomaInventarioViewSet(viewsets.ModelViewSet):
    queryset = TomaInventario.objects.prefetch_related('detalles__producto').all()
    serializer_class = TomaInventarioSerializer

    def perform_create(self, serializer):
        serializer.save(
            usuario=self.request.user if self.request.user.is_authenticated else None
        )

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def registrar_conteo(self, request, pk=None):
        toma = self.get_object()
        if toma.estado != TomaInventario.Estado.ABIERTA:
            return Response(
                {'error': 'La toma de inventario ya está cerrada.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        codigo = str(request.data.get('codigo', '')).strip()
        if not codigo:
            return Response(
                {'error': 'Indique un código válido.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            stock_fisico = int(request.data.get('stock_fisico', 0))
        except (ValueError, TypeError):
            return Response(
                {'error': 'El stock físico debe ser un número entero válido.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if stock_fisico < 0:
            return Response(
                {'error': 'El stock físico debe ser mayor o igual a 0.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            producto = _buscar_producto_tolerante(codigo, lock=False)
            if not producto:
                return Response(
                    {'error': f"No existe producto activo con código '{codigo}'."},
                    status=status.HTTP_404_NOT_FOUND,
                )

            stock_sistema = int(producto.stock_actual or 0)
            diferencia = stock_fisico - stock_sistema

            DetalleTomaInventario.objects.update_or_create(
                toma=toma,
                producto=producto,
                defaults={
                    'stock_sistema': stock_sistema,
                    'stock_fisico': stock_fisico,
                    'diferencia': diferencia,
                },
            )
            return Response(
                TomaInventarioSerializer(toma).data,
                status=status.HTTP_200_OK,
            )
        except DatabaseError as exc:
            logger.exception("Error de BD en registrar_conteo: %s", exc)
            return Response(
                {'error': 'Error de base de datos al registrar el conteo.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        except Exception as exc:
            logger.exception("Error inesperado en registrar_conteo: %s", exc)
            return Response(
                {'error': 'Ocurrió un error inesperado al registrar el conteo.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def cerrar(self, request, pk=None):
        toma = self.get_object()
        if toma.estado == TomaInventario.Estado.CERRADA:
            return Response(
                {'error': 'Esta toma ya fue cerrada.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            for detalle in toma.detalles.select_related('producto').select_for_update():
                producto = detalle.producto
                stock_anterior = int(producto.stock_actual or 0)
                stock_nuevo = int(detalle.stock_fisico or 0)
                diferencia = stock_nuevo - stock_anterior

                detalle.stock_sistema = stock_anterior
                detalle.diferencia = diferencia
                detalle.save(update_fields=['stock_sistema', 'diferencia'])

                if diferencia != 0:
                    producto.stock_actual = stock_nuevo
                    producto.save(update_fields=['stock_actual', 'actualizado_en'])

                    MovimientoInventario.objects.create(
                        producto=producto,
                        tipo=MovimientoInventario.Tipo.AJUSTE,
                        cantidad=abs(diferencia),
                        stock_anterior=stock_anterior,
                        stock_nuevo=stock_nuevo,
                        observacion=f'Ajuste Toma #{toma.id} ({toma.titulo})',
                        usuario=request.user if request.user.is_authenticated else None,
                    )

            toma.estado = TomaInventario.Estado.CERRADA
            toma.fecha_cierre = timezone.now()
            toma.save(update_fields=['estado', 'fecha_cierre'])

            _intentar_sincronizar_drive()

            return Response(TomaInventarioSerializer(toma).data, status=status.HTTP_200_OK)
        except DatabaseError as exc:
            logger.exception("Error de BD al cerrar toma de inventario #%s: %s", toma.id, exc)
            return Response(
                {'error': 'Error de base de datos al cerrar la toma de inventario.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        except Exception as exc:
            logger.exception("Error inesperado al cerrar toma de inventario #%s: %s", toma.id, exc)
            return Response(
                {'error': 'Ocurrió un error inesperado al cerrar la toma de inventario.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class PedidoFaltanteViewSet(viewsets.ModelViewSet):
    queryset = PedidoFaltante.objects.prefetch_related('items__producto').all()
    serializer_class = PedidoFaltanteSerializer

    def perform_create(self, serializer):
        serializer.save(
            usuario=self.request.user if self.request.user.is_authenticated else None
        )

    @action(detail=False, methods=['post'])
    @transaction.atomic
    def generar_sugeridos(self, request):
        try:
            observacion = str(
                request.data.get('observacion', 'Reposición ítems en stock 0')
            ).strip()
            pedido = PedidoFaltante.objects.create(
                estado=PedidoFaltante.Estado.BORRADOR,
                observacion=observacion or None,
                usuario=request.user if request.user.is_authenticated else None,
            )

            productos_en_cero = Producto.objects.filter(
                activo=True,
                stock_actual__isnull=False,
                stock_actual__lte=0,
            )

            items = []
            for prod in productos_en_cero:
                minimo = int(prod.stock_minimo or 0)
                actual = int(prod.stock_actual or 0)
                objetivo = max(minimo, 1)
                sugerido = max(objetivo - actual, 1)
                items.append(
                    ItemPedidoFaltante(
                        pedido=pedido,
                        producto=prod,
                        cantidad_sugerida=sugerido,
                        cantidad_a_pedir=sugerido,
                    )
                )

            if items:
                ItemPedidoFaltante.objects.bulk_create(items)

            return Response(
                {
                    'items_agregados': len(items),
                    'pedido': PedidoFaltanteSerializer(pedido).data,
                },
                status=status.HTTP_201_CREATED,
            )
        except DatabaseError as exc:
            logger.exception("Error de BD en generar_sugeridos: %s", exc)
            return Response(
                {'error': 'Error de base de datos al generar pedidos sugeridos.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        except Exception as exc:
            logger.exception("Error inesperado en generar_sugeridos: %s", exc)
            return Response(
                {'error': 'Ocurrió un error inesperado al generar pedidos sugeridos.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    @action(detail=False, methods=['post'])
    @transaction.atomic
    def generar_desde_ml(self, request):
        if not _es_usuario_admin(request.user):
            return Response(
                {'error': 'Acceso restringido a usuarios con rol Administrador.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            ids_raw = request.data.get('producto_ids', [])
            if not isinstance(ids_raw, list) or not ids_raw:
                return Response(
                    {'error': 'Debe enviar al menos un producto_id crítico.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            producto_ids = []
            for raw_id in ids_raw:
                try:
                    pid = int(raw_id)
                    if pid > 0 and pid not in producto_ids:
                        producto_ids.append(pid)
                except (ValueError, TypeError):
                    continue

            if not producto_ids:
                return Response(
                    {'error': 'No se recibieron IDs de producto válidos.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            observacion = str(
                request.data.get('observacion', 'Reposición crítica sugerida por IA / ML')
            ).strip()

            pedido = PedidoFaltante.objects.create(
                estado=PedidoFaltante.Estado.BORRADOR,
                observacion=observacion or None,
                usuario=request.user if request.user.is_authenticated else None,
            )

            productos = Producto.objects.filter(activo=True, id__in=producto_ids)
            items = []
            for prod in productos:
                actual = int(prod.stock_actual or 0)
                minimo = int(prod.stock_minimo or 0)
                objetivo = max(minimo, actual + 2, 1)
                sugerido = max(objetivo - actual, 1)
                items.append(
                    ItemPedidoFaltante(
                        pedido=pedido,
                        producto=prod,
                        cantidad_sugerida=sugerido,
                        cantidad_a_pedir=sugerido,
                    )
                )

            if items:
                ItemPedidoFaltante.objects.bulk_create(items)

            return Response(
                {
                    'items_agregados': len(items),
                    'pedido': PedidoFaltanteSerializer(pedido).data,
                },
                status=status.HTTP_201_CREATED,
            )
        except DatabaseError as exc:
            logger.exception("Error de BD en generar_desde_ml: %s", exc)
            return Response(
                {'error': 'Error de base de datos al generar pedido desde ML.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        except Exception as exc:
            logger.exception("Error inesperado en generar_desde_ml: %s", exc)
            return Response(
                {'error': 'Ocurrió un error inesperado al generar el pedido ML.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def recibir(self, request, pk=None):
        pedido = self.get_object()
        if pedido.estado == PedidoFaltante.Estado.RECIBIDO:
            return Response(
                {'error': 'Este pedido ya fue marcado como recibido.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            for item in pedido.items.select_related('producto').select_for_update():
                producto = item.producto
                stock_anterior = int(producto.stock_actual or 0)
                cantidad_pedida = int(item.cantidad_a_pedir or 0)
                stock_nuevo = stock_anterior + cantidad_pedida

                producto.stock_actual = stock_nuevo
                producto.save(update_fields=['stock_actual', 'actualizado_en'])

                MovimientoInventario.objects.create(
                    producto=producto,
                    tipo=MovimientoInventario.Tipo.INGRESO,
                    cantidad=cantidad_pedida,
                    stock_anterior=stock_anterior,
                    stock_nuevo=stock_nuevo,
                    observacion=f'Recepción Pedido Faltante #{pedido.id}',
                    usuario=request.user if request.user.is_authenticated else None,
                )

            pedido.estado = PedidoFaltante.Estado.RECIBIDO
            pedido.save(update_fields=['estado', 'actualizado_en'])

            _intentar_sincronizar_drive()

            return Response(PedidoFaltanteSerializer(pedido).data, status=status.HTTP_200_OK)
        except DatabaseError as exc:
            logger.exception("Error de BD al recibir pedido faltante #%s: %s", pedido.id, exc)
            return Response(
                {'error': 'Error de base de datos al recibir el pedido.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        except Exception as exc:
            logger.exception("Error inesperado al recibir pedido faltante #%s: %s", pedido.id, exc)
            return Response(
                {'error': 'Ocurrió un error inesperado al recibir el pedido.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class AnalisisMLView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _es_usuario_admin(request.user):
            return Response(
                {'error': 'Acceso restringido a usuarios con rol Administrador.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            dias = request.query_params.get('dias', '180')
            top = request.query_params.get('top', '10')
            resultado = analizar_rotacion_y_fechas_ml(dias_ventana=dias, top_n=top)
            return Response(resultado, status=status.HTTP_200_OK)
        except DatabaseError as exc:
            logger.exception("Error de BD en AnalisisMLView.get: %s", exc)
            return Response(
                {'error': 'Error de base de datos al ejecutar el análisis ML.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        except Exception as exc:
            logger.exception("Error inesperado en AnalisisMLView.get: %s", exc)
            return Response(
                {'error': 'No se pudo completar el análisis estadístico/ML.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class UsuarioActualView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            user = request.user
            grupos = list(user.groups.values_list('name', flat=True))
            return Response(
                {
                    'id': user.id,
                    'username': user.username,
                    'email': user.email,
                    'is_staff': user.is_staff,
                    'es_admin': _es_usuario_admin(user),
                    'groups': grupos,
                }
            )
        except Exception as exc:
            logger.exception("Error en UsuarioActualView.get: %s", exc)
            return Response(
                {'error': 'No se pudieron obtener los datos del usuario actual.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )