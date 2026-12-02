# bodega/admin.py
from django.contrib import admin
from .models import (
    DetalleTomaInventario,
    ItemPedidoFaltante,
    MovimientoInventario,
    PedidoFaltante,
    Producto,
    TomaInventario,
)


@admin.register(Producto)
class ProductoAdmin(admin.ModelAdmin):
    list_display = (
        'codigo',
        'codigo_barras',
        'marca',
        'detalle',
        'stock_actual',
        'stock_minimo',
        'ubicacion',
        'activo',
    )
    search_fields = ('codigo', 'codigo_barras', 'marca', 'detalle', 'ubicacion')
    list_filter = ('marca', 'activo')
    list_editable = ('stock_actual', 'stock_minimo', 'ubicacion')
    ordering = ('detalle', 'codigo')


@admin.register(MovimientoInventario)
class MovimientoInventarioAdmin(admin.ModelAdmin):
    list_display = (
        'fecha',
        'tipo',
        'producto',
        'cantidad',
        'stock_anterior',
        'stock_nuevo',
        'orden_trabajo',
        'usuario',
    )
    search_fields = ('producto__codigo', 'producto__detalle', 'orden_trabajo', 'observacion')
    list_filter = ('tipo', 'fecha')
    date_hierarchy = 'fecha'


class DetalleTomaInline(admin.TabularInline):
    model = DetalleTomaInventario
    extra = 0
    readonly_fields = ('stock_sistema', 'diferencia')


@admin.register(TomaInventario)
class TomaInventarioAdmin(admin.ModelAdmin):
    list_display = ('id', 'titulo', 'estado', 'usuario', 'fecha_inicio', 'fecha_cierre')
    list_filter = ('estado',)
    inlines = [DetalleTomaInline]


class ItemPedidoInline(admin.TabularInline):
    model = ItemPedidoFaltante
    extra = 0


@admin.register(PedidoFaltante)
class PedidoFaltanteAdmin(admin.ModelAdmin):
    list_display = ('id', 'estado', 'usuario', 'creado_en', 'actualizado_en')
    list_filter = ('estado',)
    inlines = [ItemPedidoInline]