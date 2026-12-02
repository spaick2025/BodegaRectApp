# bodega/management/commands/importar_excel.py
import openpyxl
from django.core.management.base import BaseCommand
from bodega.models import Producto


class Command(BaseCommand):
    help = 'Migra el inventario desde el Excel con macros hacia PostgreSQL'

    def add_arguments(self, parser):
        parser.add_argument('archivo', type=str)
        parser.add_argument('--hoja', type=str, default=None)

    def handle(self, *args, **options):
        wb = openpyxl.load_workbook(options['archivo'], data_only=True)
        ws = wb[options['hoja']] if options['hoja'] else wb.active
        creados, actualizados = 0, 0

        for row in ws.iter_rows(min_row=2, values_only=True):
            if not row or len(row) < 5:
                continue

            codigo = str(row[0]).strip() if row[0] is not None else ''
            if not codigo or codigo.upper() == 'CODIGO':
                continue

            cod_barras = str(row[1]).strip() if row[1] is not None and str(row[1]).strip() else None
            marca = str(row[2]).strip() if row[2] is not None and str(row[2]).strip() else 'GENERICO'
            detalle = str(row[3]).strip() if row[3] is not None else ''
            cantidad = int(float(row[4])) if isinstance(row[4], (int, float)) else 0

            _, created = Producto.objects.update_or_create(
                codigo=codigo,
                defaults={
                    'codigo_barras': cod_barras,
                    'marca': marca,
                    'detalle': detalle,
                    'stock_actual': cantidad,
                },
            )
            if created:
                creados += 1
            else:
                actualizados += 1

        self.stdout.write(
            self.style.SUCCESS(
                f'Migración lista: {creados} creados, {actualizados} actualizados.'
            )
        )