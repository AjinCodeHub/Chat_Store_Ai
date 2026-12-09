from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AdminCategoryViewSet,
    AdminProductViewSet,
    AdminStoreSettingsView,
    AdminVoiceProductView,
    AdminVoiceUndoView,
    LoginView,
    LogoutView,
    MeView,
    PublicCategoryListView,
    PublicProductListView,
    PublicStoreView,
)

router = DefaultRouter()
router.register(r'admin/categories', AdminCategoryViewSet, basename='admin-categories')
router.register(r'admin/products', AdminProductViewSet, basename='admin-products')

urlpatterns = [
    path('auth/login/', LoginView.as_view(), name='auth-login'),
    path('auth/logout/', LogoutView.as_view(), name='auth-logout'),
    path('auth/me/', MeView.as_view(), name='auth-me'),
    path('store/', PublicStoreView.as_view(), name='public-store'),
    path('products/', PublicProductListView.as_view(), name='public-products'),
    path('categories/', PublicCategoryListView.as_view(), name='public-categories'),
    path('admin/settings/', AdminStoreSettingsView.as_view(), name='admin-settings'),
    path('admin/products/voice/', AdminVoiceProductView.as_view(), name='admin-products-voice'),
    path('admin/products/voice/undo/', AdminVoiceUndoView.as_view(), name='admin-products-voice-undo'),
    path('', include(router.urls)),
]
