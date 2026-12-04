# bodega/services/drive_csv.py
from django.conf import settings
from google.oauth2 import service_account
from googleapiclient.discovery import build
from ..models import Producto

SCOPES = ['https://www.googleapis.com/auth/spreadsheets']


def sincronizar_csv_google_drive():
    creds_path = getattr(settings, 'GOOGLE_DRIVE_CREDENTIALS_FILE', None)
    spreadsheet_id = getattr(settings, 'GOOGLE_DRIVE_CSV_FILE_ID', None)
    nombre_hoja = getattr(settings, 'GOOGLE_SHEETS_REPUESTOS_TAB', 'Hoja 1')

    if not creds_path or not spreadsheet_id:
        raise ValueError(
            'Falta configurar GOOGLE_DRIVE_CREDENTIALS_FILE o GOOGLE_DRIVE_CSV_FILE_ID en settings.py.'
        )

    creds = service_account.Credentials.from_service_account_file(creds_path, scopes=SCOPES)
    service = build('sheets', 'v4', credentials=creds)

    filas = [['CODIGO', 'MARCA', 'DETALLE', 'CANTIDAD']]
    productos = Producto.objects.filter(activo=True).order_by('id')

    for p in productos:
        filas.append([
            str(p.codigo or '').strip(),
            str(p.marca or '').strip(),
            str(p.detalle or '').strip(),
            int(p.stock_actual or 0),
        ])

    service.spreadsheets().values().clear(
        spreadsheetId=spreadsheet_id,
        range=f"'{nombre_hoja}'!A:D",
    ).execute()

    resultado = (
        service.spreadsheets()
        .values()
        .update(
            spreadsheetId=spreadsheet_id,
            range=f"'{nombre_hoja}'!A1",
            valueInputOption='RAW',
            body={'values': filas},
        )
        .execute()
    )

    return {
        'hoja': nombre_hoja,
        'filas_actualizadas': resultado.get('updatedRows', len(filas)),
    }