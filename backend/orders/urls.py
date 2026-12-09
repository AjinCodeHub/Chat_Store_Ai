from django.urls import path
from .views import (
    AdminAlertListView,
    AdminAlertMarkReadView,
    AdminOrderListView,
    AdminOrderStatusUpdateView,
    PublicOrderStatusView,
    admin_order_stream_view,
)

urlpatterns = [
    path('orders/<str:code>/status/', PublicOrderStatusView.as_view(), name='public-order-status'),
    path('admin/orders/', AdminOrderListView.as_view(), name='admin-orders'),
    path('admin/orders/alerts/', AdminAlertListView.as_view(), name='admin-orders-alerts'),
    path('admin/orders/alerts/read/', AdminAlertMarkReadView.as_view(), name='admin-orders-alerts-read'),
    path('admin/orders/stream/', admin_order_stream_view, name='admin-orders-stream'),
    path('admin/orders/<int:pk>/status/', AdminOrderStatusUpdateView.as_view(), name='admin-order-status'),
]
