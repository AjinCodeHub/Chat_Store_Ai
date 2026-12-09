from django.contrib.auth import authenticate
from django.db.models import Q
from rest_framework import permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Category, Product, StoreSettings
from .serializers import (
    CategorySerializer,
    ProductSerializer,
    StoreSettingsSerializer,
)
from .voice_parser import execute_voice_command, execute_voice_undo, parse_voice_command


class IsStoreAdmin(permissions.BasePermission):
    """Allow access only to authenticated staff/admin users."""

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        username = (request.data.get('username') or '').strip()
        password = request.data.get('password') or ''
        if not username or not password:
            return Response(
                {'detail': 'Username and password are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = authenticate(request, username=username, password=password)
        if not user or not user.is_staff:
            return Response(
                {'detail': 'Invalid admin credentials.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                'access': str(refresh.access_token),
                'refresh': str(refresh),
                'user': {
                    'id': user.id,
                    'username': user.username,
                    'email': user.email,
                    'is_staff': user.is_staff,
                },
            }
        )


class LogoutView(APIView):
    permission_classes = [IsStoreAdmin]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except Exception:
                pass
        return Response({'detail': 'Logged out successfully.'})


class MeView(APIView):
    permission_classes = [IsStoreAdmin]

    def get(self, request):
        return Response(
            {
                'id': request.user.id,
                'username': request.user.username,
                'email': request.user.email,
                'is_staff': request.user.is_staff,
            }
        )


class PublicStoreView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        settings_obj = StoreSettings.get_solo()
        serializer = StoreSettingsSerializer(settings_obj, context={'request': request})
        return Response(serializer.data)


class PublicProductListView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        queryset = Product.objects.select_related('category').prefetch_related('aliases').all()
        search = (request.query_params.get('search') or '').strip()
        category = (request.query_params.get('category') or '').strip()
        if category:
            queryset = queryset.filter(
                Q(category__slug__iexact=category) | Q(category__name__iexact=category)
            )
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(aliases__text__icontains=search)
                | Q(category__name__icontains=search)
            ).distinct()
        serializer = ProductSerializer(queryset, many=True, context={'request': request})
        return Response(serializer.data)


class PublicCategoryListView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        categories = Category.objects.all()
        serializer = CategorySerializer(categories, many=True)
        return Response(serializer.data)


class AdminStoreSettingsView(APIView):
    permission_classes = [IsStoreAdmin]

    def get(self, request):
        settings_obj = StoreSettings.get_solo()
        serializer = StoreSettingsSerializer(settings_obj, context={'request': request})
        return Response(serializer.data)

    def put(self, request):
        settings_obj = StoreSettings.get_solo()
        serializer = StoreSettingsSerializer(
            settings_obj, data=request.data, partial=True, context={'request': request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def patch(self, request):
        return self.put(request)


class AdminCategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [IsStoreAdmin]
    pagination_class = None


class AdminProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.select_related('category').prefetch_related('aliases').all()
    serializer_class = ProductSerializer
    permission_classes = [IsStoreAdmin]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        search = (self.request.query_params.get('search') or '').strip()
        category = (self.request.query_params.get('category') or '').strip()
        if category:
            qs = qs.filter(category_id=category) if category.isdigit() else qs.filter(category__slug__iexact=category)
        if search:
            qs = qs.filter(
                Q(name__icontains=search) | Q(aliases__text__icontains=search)
            ).distinct()
        return qs


class AdminVoiceProductView(APIView):
    permission_classes = [IsStoreAdmin]

    def post(self, request):
        text = (request.data.get('text') or '').strip()
        confirm = bool(request.data.get('confirm', False))
        parsed = parse_voice_command(text)
        if parsed.get('intent') == 'unknown':
            return Response(
                {'status': 'error', 'message': parsed.get('error'), 'parsed': parsed},
                status=status.HTTP_400_BAD_REQUEST,
            )
        result = execute_voice_command(parsed, confirm=confirm)
        result['parsed'] = parsed
        if result.get('status') == 'error':
            return Response(result, status=status.HTTP_400_BAD_REQUEST)
        return Response(result)


class AdminVoiceUndoView(APIView):
    permission_classes = [IsStoreAdmin]

    def post(self, request):
        undo_payload = request.data.get('undo')
        if not isinstance(undo_payload, dict):
            return Response(
                {'status': 'error', 'message': 'Undo payload is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        result = execute_voice_undo(undo_payload)
        if result.get('status') == 'error':
            return Response(result, status=status.HTTP_400_BAD_REQUEST)
        return Response(result)
