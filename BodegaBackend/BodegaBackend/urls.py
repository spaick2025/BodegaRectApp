from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from bodega.views import (
    AnalisisMLView,
    MovimientoInventarioViewSet,
    PedidoFaltanteViewSet,
    ProductoViewSet,
    TomaInventarioViewSet,
    UsuarioActualView,
)

router = DefaultRouter()
router.register(r'productos', ProductoViewSet, basename='producto')
router.register(r'movimientos', MovimientoInventarioViewSet, basename='movimiento')
router.register(r'tomas', TomaInventarioViewSet, basename='toma')
router.register(r'pedidos-faltantes', PedidoFaltanteViewSet, basename='pedido-faltante')

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('api/bodega/me/', UsuarioActualView.as_view(), name='usuario_actual'),
    path('api/bodega/analisis-ml/', AnalisisMLView.as_view(), name='analisis-ml'),
    path('api/bodega/', include(router.urls)),
]