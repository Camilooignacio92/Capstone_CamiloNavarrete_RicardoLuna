import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  SafeAreaView,
  Modal,
  TextInput,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../config/supabase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function BookingsScreen() {
  const { user, activeRole, isSuperAdmin } = useAuth();
  const { theme } = useTheme();
  const isSeller = activeRole === 'seller';

  const [bookings, setBookings] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal de Calificación (Comprador)
  const [rateModalVisible, setRateModalVisible] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [ratingStars, setRatingStars] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingRate, setSubmittingRate] = useState(false);

  // Modal de Subida de Documentación (Vendedor)
  const [docModalVisible, setDocModalVisible] = useState(false);
  const [docType, setDocType] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [submittingDoc, setSubmittingDoc] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [activeRole, user?.email])
  );

  const loadData = async () => {
    setLoading(true);
    await fetchBookings();
    if (isSeller) {
      await fetchMyDocuments();
    }
    setLoading(false);
  };

  const fetchBookings = async () => {
    try {
      let query = supabase
        .from('bookings')
        .select('*')
        .order('created_at', { ascending: false });

      if (isSeller) {
        // Si eres SuperAdmin en modo demo ves todas las solicitudes entrantes para poder concretarlas;
        // si eres vendedor externo ves las dirigidas a tu correo
        if (!isSuperAdmin) {
          query = query.eq('seller_email', user?.email);
        }
      } else {
        query = query.eq('buyer_email', user?.email);
      }

      const { data, error } = await query;
      if (error) throw error;
      setBookings(data || []);
    } catch (error) {
      console.log('Error cargando arriendos:', error);
    }
  };

  const fetchMyDocuments = async () => {
    try {
      const { data, error } = await supabase
        .from('provider_documents')
        .select('*')
        .eq('user_email', user?.email)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setDocuments(data || []);
    } catch (error) {
      console.log('Error cargando documentos:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  // VENDEDOR: Marcar arriendo como concretado
  const handleCompleteBooking = async (booking) => {
    Alert.alert(
      'Concretar Arriendo',
      `¿Confirmas que el arriendo de "${booking.machine_name}" por $${booking.total_price} ha finalizado y se concretó el pago?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, Concretar',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('bookings')
                .update({ status: 'completed' })
                .eq('id', booking.id);

              if (error) throw error;
              Alert.alert(
                'Arriendo Concretado',
                'El estado cambió a COMPLETADO. Ahora en la Vista Comprador puedes calificar el servicio y en Super Admin se sumó al ingreso concretado.'
              );
              await fetchBookings();
            } catch (err) {
              Alert.alert('Error', err.message);
            }
          },
        },
      ]
    );
  };

  // COMPRADOR: Enviar calificación con estrellas
  const openRateModal = (booking) => {
    setSelectedBooking(booking);
    setRatingStars(5);
    setReviewComment('');
    setRateModalVisible(true);
  };

  const handleSubmitRating = async () => {
    if (!selectedBooking) return;
    setSubmittingRate(true);
    try {
      const { error } = await supabase
        .from('bookings')
        .update({
          rating: ratingStars,
          review_comment: reviewComment.trim() || 'Excelente servicio y equipo operativo.',
        })
        .eq('id', selectedBooking.id);

      if (error) throw error;

      // Actualizar promedio real en tabla machines
      if (selectedBooking.machine_id) {
        const { data: ratedBookings } = await supabase
          .from('bookings')
          .select('rating')
          .eq('machine_id', selectedBooking.machine_id)
          .not('rating', 'is', null);

        if (ratedBookings && ratedBookings.length > 0) {
          const avg =
            ratedBookings.reduce((acc, b) => acc + b.rating, 0) / ratedBookings.length;
          await supabase
            .from('machines')
            .update({ rating: Number(avg.toFixed(1)) })
            .eq('id', selectedBooking.machine_id);
        }
      }

      setRateModalVisible(false);
      Alert.alert(
        '¡Calificación Guardada!',
        'Tu puntuación ya se refleja en el catálogo y en el historial del vendedor.'
      );
      await fetchBookings();
    } catch (err) {
      Alert.alert('Error al calificar', err.message);
    } finally {
      setSubmittingRate(false);
    }
  };

  // VENDEDOR: Subir documentación legal/técnica
  const handleUploadDocument = async () => {
    if (!docType.trim()) {
      Alert.alert('Campo requerido', 'Indica el tipo de documento (ej. Padrón / Revisión Técnica / RUT Empresa).');
      return;
    }

    setSubmittingDoc(true);
    try {
      const { error } = await supabase.from('provider_documents').insert([
        {
          user_id: user?.id,
          user_email: user?.email,
          doc_type: docType.trim(),
          doc_url: docUrl.trim() || 'https://vectum-docs.cl/certificado-verificacion.pdf',
          status: 'pending',
        },
      ]);

      if (error) throw error;

      setDocModalVisible(false);
      setDocType('');
      setDocUrl('');
      await fetchMyDocuments();

      Alert.alert(
        'Documento Enviado',
        'Tu documentación quedó en revisión por el Super Administrador.'
      );
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setSubmittingDoc(false);
    }
  };

  const latestDoc = documents[0];

  const renderBookingCard = ({ item }) => {
    const isCompleted = item.status === 'completed';

    return (
      <View
        style={[
          styles.card,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <View style={styles.cardTop}>
          <Text style={[styles.machineTitle, { color: theme.text }]}>
            {item.machine_name}
          </Text>
          <View
            style={[
              styles.statusBadge,
              { backgroundColor: isCompleted ? '#dcfce7' : '#fef3c7' },
            ]}
          >
            <Text
              style={[
                styles.statusText,
                { color: isCompleted ? '#15803d' : '#b45309' },
              ]}
            >
              {isCompleted ? 'Concretado' : 'En Curso'}
            </Text>
          </View>
        </View>

        <Text style={[styles.detailText, { color: theme.subtext }]}>
          {isSeller ? `Cliente: ${item.buyer_email}` : `Proveedor: ${item.seller_email}`}
        </Text>
        <Text style={[styles.detailText, { color: theme.subtext }]}>
          Duración: {item.days} {item.days === 1 ? 'día' : 'días'} • Total:{' '}
          <Text style={{ fontWeight: '800', color: theme.text }}>${item.total_price}</Text>
        </Text>

        {/* ACCIÓN PARA VENDEDOR: Concretar el arriendo */}
        {isSeller && !isCompleted && (
          <TouchableOpacity
            style={styles.completeBtn}
            onPress={() => handleCompleteBooking(item)}
          >
            <Ionicons name="checkmark-done-circle" size={20} color="#ffffff" />
            <Text style={styles.completeBtnText}>Concretar Arriendo / Venta</Text>
          </TouchableOpacity>
        )}

        {/* ACCIÓN PARA COMPRADOR: Calificar cuando ya está concretado */}
        {!isSeller && isCompleted && !item.rating && (
          <TouchableOpacity
            style={styles.rateBtn}
            onPress={() => openRateModal(item)}
          >
            <Ionicons name="star" size={18} color="#0f172a" />
            <Text style={styles.rateBtnText}>Calificar Arriendo</Text>
          </TouchableOpacity>
        )}

        {/* MOSTRAR CALIFICACIÓN YA REALIZADA (EN AMBAS VISTAS) */}
        {item.rating && (
          <View style={[styles.ratedBox, { backgroundColor: theme.iconBox }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Ionicons
                  key={star}
                  name={star <= item.rating ? 'star' : 'star-outline'}
                  size={16}
                  color="#f59e0b"
                />
              ))}
              <Text style={[styles.ratedScore, { color: theme.text }]}>
                ({item.rating}/5)
              </Text>
            </View>
            {item.review_comment ? (
              <Text style={[styles.reviewText, { color: theme.subtext }]}>
                "{item.review_comment}"
              </Text>
            ) : null}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.header,
          { backgroundColor: theme.card, borderBottomColor: theme.border },
        ]}
      >
        <Text style={[styles.headerTitle, { color: theme.text }]}>
          {isSeller ? 'Ventas y Documentación' : 'Mis Arriendos'}
        </Text>
        <Text style={[styles.headerSub, { color: theme.subtext }]}>
          {isSeller
            ? 'Gestiona los arriendos solicitados y tu acreditación documental'
            : 'Historial de arriendos solicitados y calificaciones'}
        </Text>
      </View>

      {/* TARJETA DE DOCUMENTACIÓN (SOLO EN VISTA VENDEDOR) */}
      {isSeller && (
        <View
          style={[
            styles.docBanner,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.docTitle, { color: theme.text }]}>
              Acreditación Documental (KYC)
            </Text>
            {latestDoc ? (
              <Text
                style={{
                  fontSize: 12,
                  marginTop: 3,
                  fontWeight: '700',
                  color:
                    latestDoc.status === 'approved'
                      ? '#10b981'
                      : latestDoc.status === 'rejected'
                      ? '#ef4444'
                      : '#f59e0b',
                }}
              >
                {latestDoc.doc_type}:{' '}
                {latestDoc.status === 'approved'
                  ? 'APROBADO ✓'
                  : latestDoc.status === 'rejected'
                  ? `DENEGADO (${latestDoc.admin_note || 'Revisar'})`
                  : 'EN REVISIÓN POR ADMIN'}
              </Text>
            ) : (
              <Text style={[styles.docSub, { color: theme.subtext }]}>
                Sube tu padrón, RUT o revisión técnica para validar tu flota.
              </Text>
            )}
          </View>

          <TouchableOpacity
            style={styles.uploadDocBtn}
            onPress={() => setDocModalVisible(true)}
          >
            <Ionicons name="cloud-upload-outline" size={18} color="#ffffff" />
            <Text style={styles.uploadDocText}>Subir Doc</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color="#f59e0b" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={bookings}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderBookingCard}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#f59e0b" />
          }
          ListEmptyComponent={
            <Text style={[styles.emptyText, { color: theme.subtext }]}>
              {isSeller
                ? 'Aún no tienes solicitudes de arriendo registradas.'
                : 'Aún no has arrendado ninguna máquina. Explora el catálogo para comenzar.'}
            </Text>
          }
        />
      )}

      {/* MODAL CALIFICAR ARRIENDO (COMPRADOR) */}
      <Modal visible={rateModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalBox,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              Calificar Arriendo
            </Text>
            <Text style={[styles.modalSub, { color: theme.subtext }]}>
              ¿Cómo fue tu experiencia con {selectedBooking?.machine_name}?
            </Text>

            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((num) => (
                <TouchableOpacity key={num} onPress={() => setRatingStars(num)}>
                  <Ionicons
                    name={num <= ratingStars ? 'star' : 'star-outline'}
                    size={36}
                    color="#f59e0b"
                  />
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.background,
                  color: theme.text,
                  borderColor: theme.border,
                  height: 80,
                },
              ]}
              placeholder="Escribe un comentario sobre el equipo y el proveedor..."
              placeholderTextColor="#64748b"
              multiline
              value={reviewComment}
              onChangeText={setReviewComment}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#334155' }]}
                onPress={() => setRateModalVisible(false)}
              >
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#f59e0b' }]}
                onPress={handleSubmitRating}
                disabled={submittingRate}
              >
                <Text style={{ color: '#0f172a', fontWeight: 'bold' }}>
                  {submittingRate ? 'Guardando...' : 'Enviar Calificación'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL SUBIR DOCUMENTACIÓN (VENDEDOR) */}
      <Modal visible={docModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalBox,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              Subir Documentación Legal
            </Text>
            <Text style={[styles.modalSub, { color: theme.subtext }]}>
              El Super Administrador revisará este documento para acreditar tu cuenta.
            </Text>

            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.background,
                  color: theme.text,
                  borderColor: theme.border,
                },
              ]}
              placeholder="Tipo (ej. Padrón Maquinaria, Revisión Técnica, RUT)"
              placeholderTextColor="#64748b"
              value={docType}
              onChangeText={setDocType}
            />

            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.background,
                  color: theme.text,
                  borderColor: theme.border,
                },
              ]}
              placeholder="Enlace PDF o Folio de documento (opcional)"
              placeholderTextColor="#64748b"
              value={docUrl}
              onChangeText={setDocUrl}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#334155' }]}
                onPress={() => setDocModalVisible(false)}
              >
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#10b981' }]}
                onPress={handleUploadDocument}
                disabled={submittingDoc}
              >
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>
                  {submittingDoc ? 'Enviando...' : 'Enviar al Admin'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { padding: 16, borderBottomWidth: 1 },
  headerTitle: { fontSize: 22, fontWeight: '800' },
  headerSub: { fontSize: 12, marginTop: 2 },
  docBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  docTitle: { fontSize: 14, fontWeight: '800' },
  docSub: { fontSize: 12, marginTop: 2 },
  uploadDocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#10b981',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  uploadDocText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  list: { padding: 12, gap: 12 },
  card: { padding: 16, borderRadius: 14, borderWidth: 1 },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  machineTitle: { fontSize: 16, fontWeight: '800', flex: 1 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 12, fontWeight: '700' },
  detailText: { fontSize: 13, marginBottom: 4 },
  completeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10b981',
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 10,
    gap: 6,
  },
  completeBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  rateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f59e0b',
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 10,
    gap: 6,
  },
  rateBtnText: { color: '#0f172a', fontWeight: '800', fontSize: 14 },
  ratedBox: { marginTop: 10, padding: 10, borderRadius: 10 },
  ratedScore: { fontSize: 12, fontWeight: '700', marginLeft: 4 },
  reviewText: { fontSize: 12, fontStyle: 'italic', marginTop: 4 },
  emptyText: { textAlign: 'center', marginTop: 40, fontSize: 14, paddingHorizontal: 20 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: { borderRadius: 16, padding: 20, borderWidth: 1 },
  modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 4 },
  modalSub: { fontSize: 13, marginBottom: 14 },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 16,
  },
  input: {
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
  },
  modalButtons: { flexDirection: 'row', gap: 10, marginTop: 6 },
  modalBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center' },
});