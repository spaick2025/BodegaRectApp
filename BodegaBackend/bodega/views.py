# bodega/views.py
from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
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


def _intentar_sincronizar_drive():
    try:
        sincronizar_csv_google_drive()
        return True, None
    except Exception as exc:
        return False, str(exc)


def _buscar_producto_tolerante(codigo, lock=False):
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

    for candidato in Producto.objects.filter(activo=True).only('id', 'codigo', 'codigo_barras'):
        c_cod = (candidato.codigo or '').strip().lstrip('0')
        c_bar = (candidato.codigo_barras or '').strip().lstrip('0')
        if sin_ceros in (c_cod, c_bar):
            return qs_base.filter(pk=candidato.pk).first()
    return None


class ProductoViewSet(viewsets.ModelViewSet):
    queryset = Producto.objects.filter(activo=True)
    serializer_class = ProductoSerializer

    def get_queryset(self):
        qs = Producto.objects.filter(activo=True)
        q = self.request.query_params.get('q', '').strip()
        ubicacion = self.request.query_params.get('ubicacion', '').strip()
        bajo_stock = self.request.query_params.get('bajo_stock', '').strip().lower()

        if q:
            filtro_q = (
                Q(codigo__icontains=q)
                | Q(codigo_barras__icontains=q)
                | Q(marca__icontains=q)
                | Q(detalle__icontains=q)
                | Q(ubicacion__icontains=q)
            )
            q_sin_ceros = q.lstrip('0')
            if q_sin_ceros and q_sin_ceros != q:
                filtro_q |= (
                    Q(codigo__icontains=q_sin_ceros)
                    | Q(codigo_barras__icontains=q_sin_ceros)
                )
            qs = qs.filter(filtro_q)
        if ubicacion:
            qs = qs.filter(ubicacion__iexact=ubicacion)
        if bajo_stock in ('1', 'true', 'yes'):
            qs = qs.filter(stock_actual__lte=F('stock_minimo'))
        return qs

    @action(detail=False, methods=['get'])
    def ubicaciones(self, request):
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
        except Exception as e:
            return Response(
                {'ok': False, 'error': str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    @action(detail=False, methods=['post'])
    @transaction.atomic
    def escanear(self, request):
        codigo = str(request.data.get('codigo', '')).strip()
        modo = str(request.data.get('modo') or request.data.get('tipo') or 'INGRESO').upper()
        cantidad = int(request.data.get('cantidad', 1))
        orden_trabajo = str(request.data.get('orden_trabajo', '')).strip()
        observacion = str(request.data.get('observacion', '')).strip()

        if not codigo:
            return Response({'error': 'Código vacío'}, status=status.HTTP_400_BAD_REQUEST)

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

        stock_anterior = producto.stock_actual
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
        stock_fisico = int(request.data.get('stock_fisico', 0))
        if not codigo or stock_fisico < 0:
            return Response(
                {'error': 'Indique un código válido y stock físico mayor o igual a 0.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        producto = _buscar_producto_tolerante(codigo, lock=False)
        if not producto:
            return Response(
                {'error': f"No existe producto activo con código '{codigo}'."},
                status=status.HTTP_404_NOT_FOUND,
            )

        stock_sistema = producto.stock_actual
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

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def cerrar(self, request, pk=None):
        toma = self.get_object()
        if toma.estado == TomaInventario.Estado.CERRADA:
            return Response(
                {'error': 'Esta toma ya fue cerrada.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        for detalle in toma.detalles.select_related('producto').select_for_update():
            producto = detalle.producto
            stock_anterior = producto.stock_actual
            stock_nuevo = detalle.stock_fisico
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

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def recibir(self, request, pk=None):
        pedido = self.get_object()
        if pedido.estado == PedidoFaltante.Estado.RECIBIDO:
            return Response(
                {'error': 'Este pedido ya fue marcado como recibido.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        for item in pedido.items.select_related('producto').select_for_update():
            producto = item.producto
            stock_anterior = producto.stock_actual
            stock_nuevo = stock_anterior + item.cantidad_a_pedir
            producto.stock_actual = stock_nuevo
            producto.save(update_fields=['stock_actual', 'actualizado_en'])

            MovimientoInventario.objects.create(
                producto=producto,
                tipo=MovimientoInventario.Tipo.INGRESO,
                cantidad=item.cantidad_a_pedir,
                stock_anterior=stock_anterior,
                stock_nuevo=stock_nuevo,
                observacion=f'Recepción Pedido Faltante #{pedido.id}',
                usuario=request.user if request.user.is_authenticated else None,
            )

        pedido.estado = PedidoFaltante.Estado.RECIBIDO
        pedido.save(update_fields=['estado', 'actualizado_en'])

        _intentar_sincronizar_drive()

        return Response(PedidoFaltanteSerializer(pedido).data, status=status.HTTP_200_OK)


class UsuarioActualView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        grupos = list(user.groups.values_list('name', flat=True))
        return Response(
            {
                'id': user.id,
                'username': user.username,
                'email': user.email,
                'is_staff': user.is_staff,
                'groups': grupos,
            }
        )