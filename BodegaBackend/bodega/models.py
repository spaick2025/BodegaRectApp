# bodega/models.py
from django.conf import settings
from django.db import models
from django.db.models import Q


class Producto(models.Model):
    codigo = models.CharField(
        max_length=60,
        unique=True,
        db_index=True,
        help_text='Código interno o manual del repuesto en bodega',
    )
    codigo_barras = models.CharField(
        max_length=120,
        blank=True,
        null=True,
        db_index=True,
        help_text='Código de barras del fabricante/empaque (opcional)',
    )
    marca = models.CharField(max_length=120, db_index=True)
    detalle = models.CharField(max_length=255, db_index=True)
    stock_actual = models.IntegerField(default=0)
    stock_minimo = models.IntegerField(default=1)
    ubicacion = models.CharField(max_length=60, blank=True, null=True)
    activo = models.BooleanField(default=True)
    creado_en = models.DateTimeField(auto_now_add=True, null=True, blank=True)
    actualizado_en = models.DateTimeField(auto_now=True, null=True, blank=True)

    class Meta:
        ordering = ['detalle', 'codigo']
        constraints = [
            models.UniqueConstraint(
                fields=['codigo_barras'],
                condition=Q(codigo_barras__isnull=False) & ~Q(codigo_barras=''),
                name='uq_producto_codigo_barras_no_vacio',
            )
        ]

    def clean(self):
        if self.codigo:
            self.codigo = self.codigo.strip().upper()
        if self.codigo_barras is not None:
            limpio = self.codigo_barras.strip()
            self.codigo_barras = limpio if limpio else None
        if self.marca:
            self.marca = self.marca.strip().upper()
        if self.detalle:
            self.detalle = self.detalle.strip().upper()
        if self.ubicacion is not None:
            ubi = self.ubicacion.strip().upper()
            self.ubicacion = ubi if ubi else None

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        identificador = (
            f"{self.codigo} / CB:{self.codigo_barras}" if self.codigo_barras else self.codigo
        )
        return f"[{identificador}] {self.marca} - {self.detalle}"


class MovimientoInventario(models.Model):
    class Tipo(models.TextChoices):
        INGRESO = 'INGRESO', 'Ingreso a Bodega'
        SALIDA = 'SALIDA', 'Salida / Taller'
        AJUSTE = 'AJUSTE', 'Ajuste por Toma de Inventario'

    producto = models.ForeignKey(
        Producto, on_delete=models.CASCADE, related_name='movimientos'
    )
    tipo = models.CharField(max_length=15, choices=Tipo.choices, db_index=True)
    cantidad = models.PositiveIntegerField(default=1)
    stock_anterior = models.IntegerField(default=0)
    stock_nuevo = models.IntegerField(default=0)
    orden_trabajo = models.CharField(max_length=40, blank=True, null=True, db_index=True)
    observacion = models.CharField(max_length=255, blank=True, null=True)
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    fecha = models.DateTimeField(auto_now_add=True, null=True, blank=True, db_index=True)

    class Meta:
        ordering = ['-fecha']

    def __str__(self):
        return f"{self.tipo} | {self.producto.codigo} | {self.cantidad}"


class TomaInventario(models.Model):
    class Estado(models.TextChoices):
        ABIERTA = 'ABIERTA', 'Abierta'
        CERRADA = 'CERRADA', 'Cerrada'

    titulo = models.CharField(max_length=120, default='Toma de Inventario')
    estado = models.CharField(max_length=15, choices=Estado.choices, default=Estado.ABIERTA)
    observacion = models.TextField(blank=True, null=True)
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    fecha_inicio = models.DateTimeField(auto_now_add=True, null=True, blank=True)
    fecha_cierre = models.DateTimeField(blank=True, null=True)

    class Meta:
        ordering = ['-fecha_inicio']


class DetalleTomaInventario(models.Model):
    toma = models.ForeignKey(
        TomaInventario, on_delete=models.CASCADE, related_name='detalles'
    )
    producto = models.ForeignKey(Producto, on_delete=models.CASCADE)
    stock_sistema = models.IntegerField(default=0)
    stock_fisico = models.IntegerField(default=0)
    diferencia = models.IntegerField(default=0)

    class Meta:
        unique_together = ('toma', 'producto')


class PedidoFaltante(models.Model):
    class Estado(models.TextChoices):
        BORRADOR = 'BORRADOR', 'Borrador'
        SOLICITADO = 'SOLICITADO', 'Solicitado'
        RECIBIDO = 'RECIBIDO', 'Recibido'

    estado = models.CharField(max_length=15, choices=Estado.choices, default=Estado.BORRADOR)
    observacion = models.TextField(blank=True, null=True)
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    creado_en = models.DateTimeField(auto_now_add=True, null=True, blank=True)
    actualizado_en = models.DateTimeField(auto_now=True, null=True, blank=True)

    class Meta:
        ordering = ['-creado_en']


class ItemPedidoFaltante(models.Model):
    pedido = models.ForeignKey(
        PedidoFaltante, on_delete=models.CASCADE, related_name='items'
    )
    producto = models.ForeignKey(Producto, on_delete=models.CASCADE)
    cantidad_sugerida = models.PositiveIntegerField(default=1)
    cantidad_a_pedir = models.PositiveIntegerField(default=1)

    class Meta:
        unique_together = ('pedido', 'producto')