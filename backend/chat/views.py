import uuid
from django.utils.html import strip_tags
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from store.models import StoreSettings
from .engine import process_chat_message
from .models import ChatMessage, ChatSession


class ChatRateThrottle(AnonRateThrottle):
    scope = 'chat'


class ChatMessageView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ChatRateThrottle]

    def post(self, request):
        raw_text = request.data.get('message') or ''
        clean_text = strip_tags(str(raw_text)).strip()[:1000]
        if not clean_text:
            return Response(
                {'detail': 'Message cannot be empty.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        session_id = strip_tags(str(request.data.get('session_id') or '')).strip()[:64]
        if not session_id:
            session_id = uuid.uuid4().hex

        session, created = ChatSession.objects.get_or_create(session_id=session_id)
        if created:
            store = StoreSettings.get_solo()
            ChatMessage.objects.create(
                session=session,
                sender='bot',
                text=store.welcome_message,
            )

        result = process_chat_message(session, clean_text)
        return Response(
            {
                'session_id': session.session_id,
                'reply': result['reply'],
                'metadata': result.get('metadata', {}),
            }
        )


class ChatHistoryView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        session_id = strip_tags(str(request.query_params.get('session_id') or '')).strip()[:64]
        store = StoreSettings.get_solo()
        if not session_id:
            session_id = uuid.uuid4().hex
        session, created = ChatSession.objects.get_or_create(session_id=session_id)
        if created:
            ChatMessage.objects.create(
                session=session,
                sender='bot',
                text=store.welcome_message,
            )

        messages = [
            {
                'id': m.id,
                'sender': m.sender,
                'text': m.text,
                'metadata': m.metadata,
                'created_at': m.created_at,
            }
            for m in session.messages.all()
        ]
        return Response({'session_id': session.session_id, 'messages': messages})
