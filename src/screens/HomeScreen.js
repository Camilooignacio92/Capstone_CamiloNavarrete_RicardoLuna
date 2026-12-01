import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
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

export default function HomeScreen({ navigation }) {
  const { user, activeRole, switchViewRole, isSuperAdmin } = useAuth();
  const { theme } = useTheme();
  const isSellerMode = activeRole === 'seller';

  const [machines, setMachines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal unificado para Subir o Editar maquinaria (Vendedor)
  const [modalVisible, setModalVisible] = useState(false);
  const [editingMachine, setEditingMachine] = useState(null);
  const [machineName, setMachineName] = useState('');
  const [machinePlate, setMachinePlate] = useState('');
  const [machinePrice, setMachinePrice] = useState('');
  const [machineCategory, setMachineCategory] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modal para Arrendar Maquinaria (Comprador)
  const [rentModalVisible, setRentModalVisible] = useState(false);
  const [selectedMachine, setSelectedMachine] = useState(null);
  const [rentDays, setRentDays] = useState('1');
  const [renting, setRenting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchMachines();
    }, [activeRole])
  );

  const fetchMachines = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('machines')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const allMachines = data || [];

      if (!isSellerMode) {
        // En Vista Comprador mostramos las aprobadas/disponibles
        const available = allMachines.filter(
          (m) => m.status === 'Disponible' || m.status === 'approved'
        );
        setMachines(available);
      } else {
        // En Vista Vendedor mostramos todas para gestionar y editar
        setMachines(allMachines);
      }
    } catch (error) {
      Alert.alert('Error', 'No se pudo cargar el catálogo de maquinaria.');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchMachines();
    setRefreshing(false);
  };

  // Abrir modal en modo CREAR
  const openCreateModal = () => {
    setEditingMachine(null);
    setMachineName('');
    setMachinePlate('');
    setMachineCategory('');
    setMachinePrice('');
    setModalVisible(true);
  };

  // Abrir modal en modo EDITAR
  const openEditModal = (item) => {
    setEditingMachine(item);
    setMachineName(item.name || item.title || '');
    setMachinePlate(item.plate || '');
    setMachineCategory(item.category || '');
    setMachinePrice(String(item.price_per_day || ''));
    setModalVisible(true);
  };

  // Guardar publicación nueva o edición
  const handleSaveMachine = async () => {
    if (!machineName.trim() || !machinePrice.trim()) {
      Alert.alert(
        'Campos requeridos',
        'Ingresa el nombre y el precio diario de la máquina.'
      );
      return;
    }

    const parsedPrice = parseFloat(machinePrice);
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      Alert.alert('Precio inválido', 'Ingresa un valor numérico mayor a 0.');
      return;
    }

    // Respaldo automático si dejan la patente vacía para cumplir restricción NOT NULL
    const finalPlate =
      machinePlate.trim().toUpperCase() ||
      `VEC-${Math.floor(1000 + Math.random() * 9000)}`;

    setSubmitting(true);
    try {
      if (editingMachine) {
        const { error } = await supabase
          .from('machines')
          .update({
            name: machineName.trim(),
            plate: finalPlate,
            price_per_day: parsedPrice,
            category: machineCategory.trim() || 'Maquinaria Pesada',
          })
          .eq('id', editingMachine.id);

        if (error) throw error;

        setModalVisible(false);
        await fetchMachines();
        Alert.alert(
          'Equipo Actualizado',
          `Los cambios de ${machineName.trim()} (${finalPlate}) fueron guardados.`
        );
      } else {
        const { error } = await supabase.from('machines').insert([
          {
            name: machineName.trim(),
            plate: finalPlate,
            price_per_day: parsedPrice,
            category: machineCategory.trim() || 'Maquinaria Pesada',
            owner_name: user?.email || 'Propietario',
            status: 'Pendiente',
            rating: 5.0,
          },
        ]);

        if (error) throw error;

        setModalVisible(false);
        await fetchMachines();
        Alert.alert(
          'Publicación Enviada a Revisión',
          `Equipo ${machineName.trim()} (Patente: ${finalPlate}) quedó en estado PENDIENTE hasta ser aprobado en "3. Admin".`
        );
      }
    } catch (error) {
      Alert.alert('Error al guardar', error.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Seleccionar tarjeta
  const handleSelectMachine = (item) => {
    if (isSellerMode) {
      openEditModal(item);
      return;
    }
    setSelectedMachine(item);
    setRentDays('1');
    setRentModalVisible(true);
  };

  // Confirmar arriendo (Comprador)
  const handleConfirmRent = async () => {
    const daysNum = parseInt(rentDays, 10) || 1;
    if (daysNum < 1) {
      Alert.alert('Días inválidos', 'Ingresa al menos 1 día de arriendo.');
      return;
    }

    setRenting(true);
    try {
      const total = daysNum * Number(selectedMachine.price_per_day || 0);

      const { error } = await supabase.from('bookings').insert([
        {
          machine_id: selectedMachine.id,
          machine_name: selectedMachine.name || selectedMachine.title,
          buyer_id: user?.id,
          buyer_email: user?.email,
          seller_email: selectedMachine.owner_name || user?.email,
          days: daysNum,
          total_price: total,
          status: 'active',
        },
      ]);

      if (error) throw error;

      setRentModalVisible(false);
      Alert.alert(
        '¡Arriendo Registrado!',
        `Tu solicitud por ${daysNum} día(s) ($${total}) quedó guardada. Revisa su estado en la pestaña "Actividad".`
      );
    } catch (err) {
      Alert.alert('Error al arrendar', err.message);
    } finally {
      setRenting(false);
    }
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) Alert.alert('Error', error.message);
  };

  const renderMachineCard = ({ item }) => {
    const isPending =
      item.status === 'Pendiente' || item.status === 'pending';

    return (
      <TouchableOpacity
        style={[
          styles.card,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
        onPress={() => handleSelectMachine(item)}
      >
        <Image
          source={{
            uri:
              item.image_url ||
              'https://images.unsplash.com/photo-1581094288338-2314dddb7ece?auto=format&fit=crop&w=800&q=80',
          }}
          style={styles.cardImage}
        />
        <View style={styles.cardContent}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              {item.name || item.title}
            </Text>
            <View style={[styles.ratingBadge, { backgroundColor: theme.iconBox }]}>
              <Ionicons name="star" size={14} color="#F59E0B" />
              <Text style={styles.ratingText}>{item.rating || '5.0'}</Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <Text style={[styles.cardCategory, { color: theme.subtext }]}>
              {item.category || 'Maquinaria Industrial'}
            </Text>
            {item.plate ? (
              <View style={styles.plateBadge}>
                <Text style={styles.plateBadgeText}>{item.plate}</Text>
              </View>
            ) : null}
          </View>

          <View style={[styles.cardFooter, { borderTopColor: theme.border }]}>
            <Text style={[styles.priceText, { color: theme.text }]}>
              ${item.price_per_day}{' '}
              <Text style={[styles.priceUnit, { color: theme.subtext }]}>
                / día
              </Text>
            </Text>

            {!isSellerMode ? (
              <View style={styles.rentPill}>
                <Text style={styles.rentPillText}>Arrendar</Text>
                <Ionicons name="arrow-forward" size={14} color="#0f172a" />
              </View>
            ) : (
              <View style={styles.sellerFooterActions}>
                <View style={styles.verifiedTag}>
                  <Ionicons
                    name={isPending ? 'time-outline' : 'shield-checkmark'}
                    size={14}
                    color={isPending ? '#F59E0B' : '#10B981'}
                  />
                  <Text
                    style={[
                      styles.verifiedText,
                      { color: isPending ? '#F59E0B' : '#10B981' },
                    ]}
                  >
                    {isPending ? 'Pendiente' : 'Disponible'}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.editPill}
                  onPress={() => openEditModal(item)}
                >
                  <Ionicons name="create-outline" size={14} color="#ffffff" />
                  <Text style={styles.editPillText}>Editar</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const calculatedTotal =
    (parseInt(rentDays, 10) || 1) * Number(selectedMachine?.price_per_day || 0);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.header,
          { backgroundColor: theme.card, borderBottomColor: theme.border },
        ]}
      >
        <View>
          <Text style={styles.brandTitle}>VECTUM</Text>
          <Text style={[styles.brandSub, { color: theme.subtext }]}>
            {isSellerMode
              ? 'Vista Vendedor • Gestión de Flota'
              : 'Vista Comprador • Catálogo B2B'}
          </Text>
        </View>

        <View style={styles.headerActions}>
          {isSellerMode && (
            <TouchableOpacity style={styles.addBtn} onPress={openCreateModal}>
              <Ionicons name="add" size={22} color="#0F172A" />
            </TouchableOpacity>
          )}

          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
            <Ionicons name="log-out-outline" size={22} color={theme.subtext} />
          </TouchableOpacity>
        </View>
      </View>

      {/* SELECTOR RÁPIDO DE LOS 3 ROLES */}
      <View
        style={[
          styles.roleSwitcherBar,
          { backgroundColor: theme.card, borderBottomColor: theme.border },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.roleChip,
            activeRole === 'buyer' && styles.roleChipActiveBuyer,
          ]}
          onPress={() => switchViewRole('buyer')}
        >
          <Text
            style={[
              styles.roleChipText,
              { color: activeRole === 'buyer' ? '#FFFFFF' : theme.subtext },
            ]}
          >
            1. Comprador
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.roleChip,
            activeRole === 'seller' && styles.roleChipActiveSeller,
          ]}
          onPress={() => switchViewRole('seller')}
        >
          <Text
            style={[
              styles.roleChipText,
              { color: activeRole === 'seller' ? '#FFFFFF' : theme.subtext },
            ]}
          >
            2. Vendedor
          </Text>
        </TouchableOpacity>

        {isSuperAdmin && (
          <TouchableOpacity
            style={[
              styles.roleChip,
              activeRole === 'superadmin' && { backgroundColor: '#f59e0b' },
            ]}
            onPress={() => switchViewRole('superadmin')}
          >
            <Text
              style={[
                styles.roleChipText,
                {
                  color:
                    activeRole === 'superadmin' ? '#0f172a' : '#f59e0b',
                },
              ]}
            >
              3. Admin
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#F59E0B" style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={machines}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderMachineCard}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#F59E0B"
            />
          }
          ListEmptyComponent={
            <Text style={[styles.emptyText, { color: theme.subtext }]}>
              {isSellerMode
                ? 'No hay publicaciones registradas. Presiona + para subir una oferta.'
                : 'No hay maquinaria disponible en este momento.'}
            </Text>
          }
        />
      )}

      {/* MODAL SUBIR O EDITAR MAQUINARIA (VENDEDOR) */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalBox,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              {editingMachine ? 'Editar Publicación' : 'Publicar Maquinaria'}
            </Text>
            <Text style={[styles.modalNote, { color: theme.subtext }]}>
              {editingMachine
                ? 'Modifica los datos y patente del equipo publicado.'
                : 'Pasará por revisión del Super Administrador antes de quedar Disponible.'}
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
              placeholder="Nombre del equipo (ej. Retroexcavadora CAT 420)"
              placeholderTextColor="#64748B"
              value={machineName}
              onChangeText={setMachineName}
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
              placeholder="Patente / Placa (ej. ABCD-12)"
              placeholderTextColor="#64748B"
              autoCapitalize="characters"
              value={machinePlate}
              onChangeText={setMachinePlate}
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
              placeholder="Categoría (ej. Excavación, Elevación)"
              placeholderTextColor="#64748B"
              value={machineCategory}
              onChangeText={setMachineCategory}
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
              placeholder="Tarifa por día (ej. 120000)"
              placeholderTextColor="#64748B"
              keyboardType="numeric"
              value={machinePrice}
              onChangeText={setMachinePrice}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#334155' }]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={{ color: '#FFF', fontWeight: 'bold' }}>
                  Cancelar
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#F59E0B' }]}
                onPress={handleSaveMachine}
                disabled={submitting}
              >
                <Text style={{ color: '#0F172A', fontWeight: 'bold' }}>
                  {submitting
                    ? 'Guardando...'
                    : editingMachine
                    ? 'Guardar Cambios'
                    : 'Enviar a Revisión'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL ARRENDAR MAQUINARIA (COMPRADOR) */}
      <Modal visible={rentModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalBox,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              Solicitar Arriendo
            </Text>
            <Text style={[styles.modalNote, { color: theme.subtext }]}>
              Equipo: {selectedMachine?.name || selectedMachine?.title}
              {selectedMachine?.plate ? ` • Patente: ${selectedMachine.plate}` : ''} ($
              {selectedMachine?.price_per_day}/día)
            </Text>

            <Text
              style={{ color: theme.text, fontWeight: '700', marginBottom: 6 }}
            >
              Cantidad de días de arriendo:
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
              keyboardType="numeric"
              value={rentDays}
              onChangeText={setRentDays}
            />

            <View style={[styles.totalBox, { backgroundColor: theme.iconBox }]}>
              <Text style={{ color: theme.subtext, fontSize: 13 }}>
                Total estimado:
              </Text>
              <Text
                style={{ color: '#f59e0b', fontSize: 22, fontWeight: '900' }}
              >
                ${calculatedTotal}
              </Text>
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#334155' }]}
                onPress={() => setRentModalVisible(false)}
              >
                <Text style={{ color: '#FFF', fontWeight: 'bold' }}>
                  Cancelar
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#2563eb' }]}
                onPress={handleConfirmRent}
                disabled={renting}
              >
                <Text style={{ color: '#FFF', fontWeight: 'bold' }}>
                  {renting ? 'Procesando...' : 'Confirmar Arriendo'}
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  brandTitle: {
    color: '#F59E0B',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1,
  },
  brandSub: { fontSize: 12 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  addBtn: {
    backgroundColor: '#F59E0B',
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutBtn: { padding: 4 },
  roleSwitcherBar: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
  },
  roleChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
  },
  roleChipActiveBuyer: {
    backgroundColor: '#2563eb',
  },
  roleChipActiveSeller: {
    backgroundColor: '#059669',
  },
  roleChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  list: { padding: 12, gap: 14 },
  card: { borderRadius: 14, overflow: 'hidden', borderWidth: 1 },
  cardImage: { width: '100%', height: 160, backgroundColor: '#334155' },
  cardContent: { padding: 14 },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: { fontSize: 17, fontWeight: 'bold', flex: 1 },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  ratingText: { color: '#F59E0B', fontWeight: 'bold', fontSize: 12 },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  cardCategory: { fontSize: 13 },
  plateBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  plateBadgeText: {
    color: '#F59E0B',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  priceText: { fontSize: 18, fontWeight: 'bold' },
  priceUnit: { fontSize: 13, fontWeight: 'normal' },
  rentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f59e0b',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  rentPillText: { color: '#0f172a', fontWeight: '800', fontSize: 12 },
  sellerFooterActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  verifiedTag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedText: { fontSize: 12, fontWeight: '600' },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#10b981',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  editPillText: { color: '#ffffff', fontWeight: '800', fontSize: 12 },
  emptyText: {
    textAlign: 'center',
    marginTop: 40,
    fontSize: 14,
    paddingHorizontal: 20,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: { borderRadius: 16, padding: 20, borderWidth: 1 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 6 },
  modalNote: { fontSize: 12, marginBottom: 14 },
  input: { borderRadius: 10, padding: 12, marginBottom: 12, borderWidth: 1 },
  totalBox: {
    padding: 12,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalButtons: { flexDirection: 'row', gap: 10, marginTop: 6 },
  modalBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center' },
});