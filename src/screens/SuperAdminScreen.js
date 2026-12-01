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
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../config/supabase';
import { useAuth } from '../context/AuthContext';

export default function SuperAdminScreen({ navigation }) {
  const { activeRole, switchViewRole } = useAuth();
  const [activeTab, setActiveTab] = useState('machines'); // 'machines' | 'bookings' | 'docs' | 'support' | 'users'
  const [machines, setMachines] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [users, setUsers] = useState([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchAdminData();
    }, [])
  );

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const [
        { data: machinesData },
        { data: docsData },
        { data: ticketsData },
        { data: usersData },
        { data: bookingsData },
      ] = await Promise.all([
        supabase.from('machines').select('*').order('created_at', { ascending: false }),
        supabase.from('provider_documents').select('*').order('created_at', { ascending: false }),
        supabase.from('support_tickets').select('*').order('created_at', { ascending: false }),
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('bookings').select('*').order('created_at', { ascending: false }),
      ]);

      setMachines(machinesData || []);
      setDocuments(docsData || []);
      setTickets(ticketsData || []);
      setUsers(usersData || []);
      setBookings(bookingsData || []);

      const revenue = (bookingsData || [])
        .filter((b) => b.status === 'completed')
        .reduce((acc, b) => acc + Number(b.total_price || 0), 0);
      setTotalRevenue(revenue);
    } catch (error) {
      Alert.alert('Error', 'No se pudieron cargar los datos de gobernanza.');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchAdminData();
    setRefreshing(false);
  };

  // 1. MÁQUINAS: Aprobar (Disponible) o Pausar (Pendiente)
  const handleUpdateMachineStatus = async (machineId, newStatus) => {
    const { error } = await supabase
      .from('machines')
      .update({ status: newStatus })
      .eq('id', machineId);

    if (error) {
      Alert.alert('Error', error.message);
      return;
    }
    Alert.alert('Actualizado', `Estado de maquinaria actualizado a: ${newStatus.toUpperCase()}`);
    await fetchAdminData();
  };

  // 2. DOCUMENTOS: Aprobar o Denegar
  const handleDocumentDecision = async (docId, decision) => {
    const { error } = await supabase
      .from('provider_documents')
      .update({
        status: decision,
        admin_note:
          decision === 'rejected' ? 'Documento ilegible o vencido. Volver a subir.' : 'Validado OK',
      })
      .eq('id', docId);

    if (error) {
      Alert.alert('Error', error.message);
      return;
    }
    Alert.alert(
      decision === 'approved' ? 'Documento Aprobado' : 'Documento Denegado',
      'El vendedor verá el estado actualizado en su panel.'
    );
    await fetchAdminData();
  };

  // 3. SOPORTE: Resolver Ticket
  const handleResolveTicket = async (ticketId) => {
    const { error } = await supabase
      .from('support_tickets')
      .update({
        status: 'resolved',
        admin_reply: 'Caso atendido y resuelto por Administración Vectum.',
      })
      .eq('id', ticketId);

    if (error) {
      Alert.alert('Error', error.message);
      return;
    }
    Alert.alert('Ticket Resuelto', 'El caso de soporte ha sido cerrado.');
    await fetchAdminData();
  };

  // 4. USUARIOS: Bloquear / Desbloquear
  const handleToggleBlockUser = async (profile) => {
    const { error } = await supabase
      .from('profiles')
      .update({ is_blocked: !profile.is_blocked })
      .eq('id', profile.id);

    if (error) {
      Alert.alert('Error', error.message);
      return;
    }
    Alert.alert(
      'Gobernanza de Usuario',
      `Usuario ${!profile.is_blocked ? 'suspendido' : 'reactivado'}.`
    );
    await fetchAdminData();
  };

  const pendingMachinesCount = machines.filter(
    (m) => m.status === 'Pendiente' || m.status === 'pending'
  ).length;
  const pendingDocsCount = documents.filter((d) => d.status === 'pending').length;
  const openTicketsCount = tickets.filter((t) => t.status === 'open').length;

  return (
    <SafeAreaView style={styles.container}>
      {/* CABECERA */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Super Administrador</Text>
          <Text style={styles.headerSub}>Centro de Control y Gobernanza Vectum</Text>
        </View>
        {navigation?.canGoBack() && (
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="close-circle" size={28} color="#94a3b8" />
          </TouchableOpacity>
        )}
      </View>

      {/* SELECTOR RÁPIDO DE LAS 3 VISTAS */}
      <View style={styles.roleSwitcherBar}>
        <TouchableOpacity
          style={styles.rolePill}
          onPress={() => {
            switchViewRole('buyer');
            if (navigation?.canGoBack()) navigation.goBack();
          }}
        >
          <Text style={[styles.rolePillText, { color: '#94a3b8' }]}>1. Comprador</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.rolePill}
          onPress={() => {
            switchViewRole('seller');
            if (navigation?.canGoBack()) navigation.goBack();
          }}
        >
          <Text style={[styles.rolePillText, { color: '#94a3b8' }]}>2. Vendedor</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.rolePill, { backgroundColor: '#f59e0b' }]}
          onPress={() => switchViewRole('superadmin')}
        >
          <Text style={[styles.rolePillText, { color: '#0f172a' }]}>3. Admin</Text>
        </TouchableOpacity>
      </View>

      {/* MÉTRICAS GLOBALES */}
      <View style={styles.kpiRow}>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiValue}>${totalRevenue}</Text>
          <Text style={styles.kpiLabel}>Ventas Concretadas</Text>
        </View>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiValue}>{pendingMachinesCount + pendingDocsCount}</Text>
          <Text style={styles.kpiLabel}>Por Aprobar</Text>
        </View>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiValue}>{openTicketsCount}</Text>
          <Text style={styles.kpiLabel}>Soporte Abierto</Text>
        </View>
      </View>

      {/* PESTAÑAS DE GESTIÓN */}
      <View style={styles.tabsRow}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'machines' && styles.tabBtnActive]}
          onPress={() => setActiveTab('machines')}
        >
          <Text style={[styles.tabText, activeTab === 'machines' && styles.tabTextActive]}>
            Equipos ({machines.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'bookings' && styles.tabBtnActive]}
          onPress={() => setActiveTab('bookings')}
        >
          <Text style={[styles.tabText, activeTab === 'bookings' && styles.tabTextActive]}>
            Arriendos ({bookings.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'docs' && styles.tabBtnActive]}
          onPress={() => setActiveTab('docs')}
        >
          <Text style={[styles.tabText, activeTab === 'docs' && styles.tabTextActive]}>
            Docs ({documents.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'support' && styles.tabBtnActive]}
          onPress={() => setActiveTab('support')}
        >
          <Text style={[styles.tabText, activeTab === 'support' && styles.tabTextActive]}>
            Soporte ({tickets.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'users' && styles.tabBtnActive]}
          onPress={() => setActiveTab('users')}
        >
          <Text style={[styles.tabText, activeTab === 'users' && styles.tabTextActive]}>
            Users ({users.length})
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#f59e0b" style={{ marginTop: 40 }} />
      ) : activeTab === 'machines' ? (
        <FlatList
          data={machines}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          renderItem={({ item }) => {
            const isAvailable = item.status === 'Disponible' || item.status === 'approved';
            return (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>{item.name || item.title}</Text>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: isAvailable ? '#10b981' : '#f59e0b' },
                    ]}
                  >
                    <Text style={styles.badgeText}>
                      {(item.status || 'PENDIENTE').toUpperCase()}
                    </Text>
                  </View>
                </View>
                <Text style={styles.cardSub}>
                  Proveedor: {item.owner_name || 'Vectum Flota'} • ${item.price_per_day}/día
                </Text>
                <View style={styles.actionsRow}>
                  {!isAvailable ? (
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#10b981' }]}
                      onPress={() => handleUpdateMachineStatus(item.id, 'Disponible')}
                    >
                      <Text style={styles.actionText}>Aprobar (Disponible)</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#ef4444' }]}
                      onPress={() => handleUpdateMachineStatus(item.id, 'Pendiente')}
                    >
                      <Text style={styles.actionText}>Pausar / Retirar</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }}
        />
      ) : activeTab === 'bookings' ? (
        <FlatList
          data={bookings}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No hay arriendos registrados aún.</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{item.machine_name}</Text>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: item.status === 'completed' ? '#10b981' : '#f59e0b' },
                  ]}
                >
                  <Text style={styles.badgeText}>
                    {item.status === 'completed' ? 'CONCRETADO' : 'EN CURSO'}
                  </Text>
                </View>
              </View>
              <Text style={styles.cardSub}>Comprador: {item.buyer_email}</Text>
              <Text style={styles.cardSub}>
                {item.days} día(s) • Total: ${item.total_price}
              </Text>
              {item.rating && (
                <Text style={{ color: '#f59e0b', fontSize: 12, marginTop: 4, fontWeight: '700' }}>
                  ⭐ Calificación: {item.rating}/5 — "{item.review_comment}"
                </Text>
              )}
            </View>
          )}
        />
      ) : activeTab === 'docs' ? (
        <FlatList
          data={documents}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No hay documentos subidos aún.</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{item.doc_type}</Text>
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor:
                        item.status === 'approved'
                          ? '#10b981'
                          : item.status === 'rejected'
                          ? '#ef4444'
                          : '#f59e0b',
                    },
                  ]}
                >
                  <Text style={styles.badgeText}>{item.status.toUpperCase()}</Text>
                </View>
              </View>
              <Text style={styles.cardSub}>Vendedor: {item.user_email}</Text>
              <Text style={styles.cardSub}>Archivo: {item.doc_url}</Text>
              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#10b981' }]}
                  onPress={() => handleDocumentDecision(item.id, 'approved')}
                >
                  <Text style={styles.actionText}>Aprobar Doc</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#ef4444' }]}
                  onPress={() => handleDocumentDecision(item.id, 'rejected')}
                >
                  <Text style={styles.actionText}>Denegar</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      ) : activeTab === 'support' ? (
        <FlatList
          data={tickets}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No hay tickets de soporte pendientes.</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{item.subject}</Text>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: item.status === 'resolved' ? '#10b981' : '#ef4444' },
                  ]}
                >
                  <Text style={styles.badgeText}>
                    {item.status === 'resolved' ? 'RESUELTO' : 'ABIERTO'}
                  </Text>
                </View>
              </View>
              <Text style={styles.cardSub}>
                De: {item.user_email} ({item.user_role})
              </Text>
              <Text style={styles.ticketMessage}>{item.message}</Text>
              {item.status === 'open' && (
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#2563eb', marginTop: 10 }]}
                  onPress={() => handleResolveTicket(item.id)}
                >
                  <Text style={styles.actionText}>Marcar Caso como Resuelto</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{item.email}</Text>
                <View style={[styles.badge, { backgroundColor: '#334155' }]}>
                  <Text style={styles.badgeText}>{(item.role || 'buyer').toUpperCase()}</Text>
                </View>
              </View>
              {item.role !== 'superadmin' && (
                <TouchableOpacity
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: item.is_blocked ? '#10b981' : '#ef4444',
                      marginTop: 10,
                    },
                  ]}
                  onPress={() => handleToggleBlockUser(item)}
                >
                  <Text style={styles.actionText}>
                    {item.is_blocked ? 'Desbloquear Usuario' : 'Suspender Usuario'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#1e293b',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  headerTitle: { color: '#f59e0b', fontSize: 20, fontWeight: '900' },
  headerSub: { color: '#94a3b8', fontSize: 12 },
  roleSwitcherBar: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
    backgroundColor: '#1e293b',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  rolePill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: 'rgba(148, 163, 184, 0.15)',
  },
  rolePillText: { fontSize: 12, fontWeight: '800' },
  kpiRow: { flexDirection: 'row', padding: 12, gap: 8 },
  kpiBox: {
    flex: 1,
    backgroundColor: '#1e293b',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  kpiValue: { color: '#f59e0b', fontSize: 18, fontWeight: '900' },
  kpiLabel: { color: '#94a3b8', fontSize: 11, marginTop: 2, textAlign: 'center' },
  tabsRow: { flexDirection: 'row', paddingHorizontal: 10, gap: 4, marginBottom: 6 },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#1e293b',
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: '#f59e0b' },
  tabText: { color: '#cbd5e1', fontWeight: '700', fontSize: 11 },
  tabTextActive: { color: '#0f172a' },
  list: { padding: 12, gap: 12, paddingBottom: 80 },
  card: {
    backgroundColor: '#1e293b',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  cardTitle: { color: '#fff', fontSize: 15, fontWeight: '700', flex: 1 },
  cardSub: { color: '#94a3b8', fontSize: 12, marginBottom: 3 },
  ticketMessage: {
    color: '#e2e8f0',
    fontSize: 13,
    backgroundColor: '#0f172a',
    padding: 10,
    borderRadius: 8,
    marginTop: 6,
  },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { color: '#0f172a', fontSize: 10, fontWeight: '800' },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  actionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  emptyText: { color: '#94a3b8', textAlign: 'center', marginTop: 40 },
});