from django.urls import path
from .views import ChatHistoryView, ChatMessageView

urlpatterns = [
    path('chat/message/', ChatMessageView.as_view(), name='chat-message'),
    path('chat/history/', ChatHistoryView.as_view(), name='chat-history'),
]
