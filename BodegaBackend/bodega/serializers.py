# bodega/serializers.py
from rest_framework import serializers
from .models import (
    DetalleTomaInventario,
    ItemPedidoFaltante,
    MovimientoInventario,
    PedidoFaltante,
    Producto,
    TomaInventario,
)


class ProductoSerializer(serializers.ModelSerializer):
    bajo_stock = serializers.SerializerMethodField()
    codigo_barras = serializers.CharField(
        max_length=120, required=False, allow_blank=True, allow_null=True
    )
    ubicacion = serializers.CharField(
        max_length=60, required=False, allow_blank=True, allow_null=True
    )

    class Meta:
        model = Producto
        fields = [
            'id',
            'codigo',
            'codigo_barras',
            'marca',
            'detalle',
            'stock_actual',
            'stock_minimo',
            'ubicacion',
            'bajo_stock',
            'activo',
            'creado_en',
            'actualizado_en',
        ]
        read_only_fields = ['creado_en', 'actualizado_en']

    def validate_codigo(self, value):
        return value.strip().upper()

    def validate_codigo_barras(self, value):
        if value is None:
            return None
        limpio = value.strip()
        return limpio if limpio else None

    def validate_marca(self, value):
        limpio = value.strip().upper()
        return limpio if limpio else 'GENERICO'

    def validate_detalle(self, value):
        return value.strip().upper()

    def validate_ubicacion(self, value):
        if value is None:
            return None
        limpio = value.strip().upper()
        return limpio if limpio else None

    def get_bajo_stock(self, obj):
        return obj.stock_actual <= obj.stock_minimo


class MovimientoInventarioSerializer(serializers.ModelSerializer):
    producto_codigo = serializers.CharField(source='producto.codigo', read_only=True)
    producto_codigo_barras = serializers.CharField(
        source='producto.codigo_barras', read_only=True, default=None
    )
    producto_marca = serializers.CharField(source='producto.marca', read_only=True)
    producto_detalle = serializers.CharField(source='producto.detalle', read_only=True)
    usuario_nombre = serializers.CharField(
        source='usuario.username', read_only=True, default=None
    )

    class Meta:
        model = MovimientoInventario
        fields = [
            'id',
            'producto',
            'producto_codigo',
            'producto_codigo_barras',
            'producto_marca',
            'producto_detalle',
            'tipo',
            'cantidad',
            'stock_anterior',
            'stock_nuevo',
            'orden_trabajo',
            'observacion',
            'usuario',
            'usuario_nombre',
            'fecha',
        ]
        read_only_fields = ['stock_anterior', 'stock_nuevo', 'usuario', 'fecha']


class DetalleTomaInventarioSerializer(serializers.ModelSerializer):
    producto_codigo = serializers.CharField(source='producto.codigo', read_only=True)
    producto_codigo_barras = serializers.CharField(
        source='producto.codigo_barras', read_only=True, default=None
    )
    producto_marca = serializers.CharField(source='producto.marca', read_only=True)
    producto_detalle = serializers.CharField(source='producto.detalle', read_only=True)

    class Meta:
        model = DetalleTomaInventario
        fields = [
            'id',
            'toma',
            'producto',
            'producto_codigo',
            'producto_codigo_barras',
            'producto_marca',
            'producto_detalle',
            'stock_sistema',
            'stock_fisico',
            'diferencia',
        ]
        read_only_fields = ['stock_sistema', 'diferencia']


class TomaInventarioSerializer(serializers.ModelSerializer):
    detalles = DetalleTomaInventarioSerializer(many=True, read_only=True)
    usuario_nombre = serializers.CharField(
        source='usuario.username', read_only=True, default=None
    )

    class Meta:
        model = TomaInventario
        fields = [
            'id',
            'titulo',
            'estado',
            'observacion',
            'usuario',
            'usuario_nombre',
            'fecha_inicio',
            'fecha_cierre',
            'detalles',
        ]
        read_only_fields = ['estado', 'usuario', 'fecha_inicio', 'fecha_cierre']


class ItemPedidoFaltanteSerializer(serializers.ModelSerializer):
    producto_codigo = serializers.CharField(source='producto.codigo', read_only=True)
    producto_codigo_barras = serializers.CharField(
        source='producto.codigo_barras', read_only=True, default=None
    )
    producto_marca = serializers.CharField(source='producto.marca', read_only=True)
    producto_detalle = serializers.CharField(source='producto.detalle', read_only=True)
    stock_actual = serializers.IntegerField(source='producto.stock_actual', read_only=True)
    stock_minimo = serializers.IntegerField(source='producto.stock_minimo', read_only=True)

    class Meta:
        model = ItemPedidoFaltante
        fields = [
            'id',
            'pedido',
            'producto',
            'producto_codigo',
            'producto_codigo_barras',
            'producto_marca',
            'producto_detalle',
            'stock_actual',
            'stock_minimo',
            'cantidad_sugerida',
            'cantidad_a_pedir',
        ]


class PedidoFaltanteSerializer(serializers.ModelSerializer):
    items = ItemPedidoFaltanteSerializer(many=True, read_only=True)
    usuario_nombre = serializers.CharField(
        source='usuario.username', read_only=True, default=None
    )

    class Meta:
        model = PedidoFaltante
        fields = [
            'id',
            'estado',
            'observacion',
            'usuario',
            'usuario_nombre',
            'creado_en',
            'actualizado_en',
            'items',
        ]
        read_only_fields = ['usuario', 'creado_en', 'actualizado_en']