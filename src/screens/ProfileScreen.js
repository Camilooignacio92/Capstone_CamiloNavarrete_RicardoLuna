import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Switch,
  Alert,
  ScrollView,
  Modal,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../config/supabase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function ProfileScreen() {
  const { user, activeRole, switchViewRole, isSuperAdmin } = useAuth();
  const { isDarkMode, toggleTheme, theme } = useTheme();

  // Modal de Soporte al Admin
  const [supportModalVisible, setSupportModalVisible] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [sendingTicket, setSendingTicket] = useState(false);

  const handleLogout = async () => {
    Alert.alert('Cerrar Sesión', '¿Deseas salir de tu cuenta?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Salir',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.auth.signOut();
          if (error) Alert.alert('Error', error.message);
        },
      },
    ]);
  };

  const handleSendTicket = async () => {
    if (!ticketSubject.trim() || !ticketMessage.trim()) {
      Alert.alert('Campos requeridos', 'Escribe el asunto y detalle de tu consulta.');
      return;
    }

    setSendingTicket(true);
    try {
      const { error } = await supabase.from('support_tickets').insert([
        {
          user_id: user?.id,
          user_email: user?.email,
          user_role: activeRole,
          subject: ticketSubject.trim(),
          message: ticketMessage.trim(),
          status: 'open',
        },
      ]);

      if (error) throw error;

      setSupportModalVisible(false);
      setTicketSubject('');
      setTicketMessage('');
      Alert.alert(
        'Solicitud Enviada',
        'Tu ticket fue enviado al Super Administrador. Pronto recibirás respuesta.'
      );
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setSendingTicket(false);
    }
  };

  const getRoleBadge = () => {
    if (activeRole === 'superadmin') return 'Vista Activa: Super Administrador';
    if (activeRole === 'seller') return 'Vista Activa: Vendedor / Proveedor';
    return 'Vista Activa: Comprador / Cliente';
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 30 }}>
        <View style={styles.header}>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Mi Cuenta</Text>
        </View>

        {/* TARJETA DE PERFIL */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={[styles.avatar, { backgroundColor: theme.badgeBg }]}>
            <Ionicons
              name={
                activeRole === 'superadmin'
                  ? 'shield-checkmark'
                  : activeRole === 'seller'
                  ? 'construct'
                  : 'person'
              }
              size={30}
              color={
                activeRole === 'superadmin'
                  ? '#f59e0b'
                  : activeRole === 'seller'
                  ? '#10b981'
                  : theme.primary
              }
            />
          </View>
          <View style={styles.profileInfo}>
            <Text style={[styles.emailText, { color: theme.text }]}>
              {user?.email || 'Usuario Vectum'}
            </Text>
            <View style={[styles.roleTag, { backgroundColor: theme.iconBox }]}>
              <Text style={[styles.roleTagText, { color: theme.subtext }]}>
                {getRoleBadge()}
              </Text>
            </View>
          </View>
        </View>

        {/* LOS 3 BOTONES DE VISTAS */}
        <Text style={[styles.sectionLabel, { color: theme.subtext }]}>
          SELECCIONAR VISTA DE USUARIO
        </Text>

        <View style={styles.rolesContainer}>
          <TouchableOpacity
            style={[
              styles.roleButton,
              {
                backgroundColor: activeRole === 'buyer' ? '#2563eb' : theme.card,
                borderColor: activeRole === 'buyer' ? '#2563eb' : theme.border,
              },
            ]}
            onPress={() => switchViewRole('buyer')}
          >
            <View style={styles.roleRow}>
              <Ionicons
                name="search"
                size={22}
                color={activeRole === 'buyer' ? '#ffffff' : '#2563eb'}
              />
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text
                  style={[
                    styles.roleButtonText,
                    { color: activeRole === 'buyer' ? '#ffffff' : theme.text },
                  ]}
                >
                  1. Vista Comprador
                </Text>
                <Text
                  style={[
                    styles.roleButtonSub,
                    { color: activeRole === 'buyer' ? '#dbeafe' : theme.subtext },
                  ]}
                >
                  Explorar maquinaria aprobada, arrendar y calificar
                </Text>
              </View>
              {activeRole === 'buyer' && (
                <Ionicons name="checkmark-circle" size={22} color="#ffffff" />
              )}
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.roleButton,
              {
                backgroundColor: activeRole === 'seller' ? '#10b981' : theme.card,
                borderColor: activeRole === 'seller' ? '#10b981' : theme.border,
              },
            ]}
            onPress={() => switchViewRole('seller')}
          >
            <View style={styles.roleRow}>
              <Ionicons
                name="construct"
                size={22}
                color={activeRole === 'seller' ? '#ffffff' : '#10b981'}
              />
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text
                  style={[
                    styles.roleButtonText,
                    { color: activeRole === 'seller' ? '#ffffff' : theme.text },
                  ]}
                >
                  2. Vista Vendedor
                </Text>
                <Text
                  style={[
                    styles.roleButtonSub,
                    { color: activeRole === 'seller' ? '#d1fae5' : theme.subtext },
                  ]}
                >
                  Subir documentación, publicar flota y concretar arriendos
                </Text>
              </View>
              {activeRole === 'seller' && (
                <Ionicons name="checkmark-circle" size={22} color="#ffffff" />
              )}
            </View>
          </TouchableOpacity>

          {isSuperAdmin && (
            <TouchableOpacity
              style={[
                styles.roleButton,
                {
                  backgroundColor: activeRole === 'superadmin' ? '#f59e0b' : theme.card,
                  borderColor: activeRole === 'superadmin' ? '#f59e0b' : theme.border,
                },
              ]}
              onPress={() => switchViewRole('superadmin')}
            >
              <View style={styles.roleRow}>
                <Ionicons
                  name="shield-half"
                  size={22}
                  color={activeRole === 'superadmin' ? '#0f172a' : '#f59e0b'}
                />
                <View style={{ marginLeft: 12, flex: 1 }}>
                  <Text
                    style={[
                      styles.roleButtonText,
                      { color: activeRole === 'superadmin' ? '#0f172a' : theme.text },
                    ]}
                  >
                    3. Vista Super Administrador
                  </Text>
                  <Text
                    style={[
                      styles.roleButtonSub,
                      { color: activeRole === 'superadmin' ? '#1e293b' : theme.subtext },
                    ]}
                  >
                    Gobernanza: aprobar equipos, documentos y soporte
                  </Text>
                </View>
                {activeRole === 'superadmin' && (
                  <Ionicons name="checkmark-circle" size={22} color="#0f172a" />
                )}
              </View>
            </TouchableOpacity>
          )}
        </View>

        <Text style={[styles.sectionLabel, { color: theme.subtext }]}>
          SOPORTE Y APARIENCIA
        </Text>

        {/* BOTÓN DE SOPORTE AL ADMINISTRADOR */}
        <TouchableOpacity
          style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={() => setSupportModalVisible(true)}
        >
          <View style={[styles.switchIconBox, { backgroundColor: '#dbeafe' }]}>
            <Ionicons name="help-buoy" size={22} color="#2563eb" />
          </View>
          <View style={styles.switchTextContainer}>
            <Text style={[styles.switchTitle, { color: theme.text }]}>
              Centro de Soporte / Ayuda Admin
            </Text>
            <Text style={[styles.switchDescription, { color: theme.subtext }]}>
              Reporta incidencias de arriendo, pagos o validación documental.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={theme.subtext} />
        </TouchableOpacity>

        {/* MODO OSCURO / CLARO */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.switchHeader}>
            <View style={[styles.switchIconBox, { backgroundColor: theme.iconBox }]}>
              <Ionicons
                name={isDarkMode ? 'moon' : 'sunny'}
                size={22}
                color={isDarkMode ? '#facc15' : '#f59e0b'}
              />
            </View>
            <View style={styles.switchTextContainer}>
              <Text style={[styles.switchTitle, { color: theme.text }]}>
                {isDarkMode ? 'Modo Oscuro' : 'Modo Claro'}
              </Text>
              <Text style={[styles.switchDescription, { color: theme.subtext }]}>
                Cambia el tema visual de la aplicación.
              </Text>
            </View>
            <Switch
              value={isDarkMode}
              onValueChange={toggleTheme}
              trackColor={{ false: '#cbd5e1', true: '#2563eb' }}
              thumbColor="#ffffff"
            />
          </View>
        </View>

        {/* CERRAR SESIÓN */}
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color="#ef4444" />
          <Text style={styles.logoutText}>Cerrar Sesión</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* MODAL TICKET DE SOPORTE */}
      <Modal visible={supportModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalBox,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              Contactar al Administrador
            </Text>
            <Text style={[styles.modalSub, { color: theme.subtext }]}>
              Envía tu consulta o reclamo directo al panel de gobernanza.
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
              placeholder="Asunto (ej. Problema con arriendo o documento)"
              placeholderTextColor="#64748b"
              value={ticketSubject}
              onChangeText={setTicketSubject}
            />

            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.background,
                  color: theme.text,
                  borderColor: theme.border,
                  height: 90,
                },
              ]}
              placeholder="Describe detalladamente tu solicitud..."
              placeholderTextColor="#64748b"
              multiline
              value={ticketMessage}
              onChangeText={setTicketMessage}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#334155' }]}
                onPress={() => setSupportModalVisible(false)}
              >
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#2563eb' }]}
                onPress={handleSendTicket}
                disabled={sendingTicket}
              >
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>
                  {sendingTicket ? 'Enviando...' : 'Enviar Ticket'}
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
  container: { flex: 1, paddingHorizontal: 20 },
  header: { paddingTop: 18, paddingBottom: 14 },
  headerTitle: { fontSize: 26, fontWeight: '800' },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 6,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  profileInfo: { flex: 1 },
  emailText: { fontSize: 16, fontWeight: '700' },
  roleTag: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginTop: 6,
  },
  roleTagText: { fontSize: 12, fontWeight: '600' },
  rolesContainer: { gap: 10, marginBottom: 14 },
  roleButton: { padding: 14, borderRadius: 14, borderWidth: 1 },
  roleRow: { flexDirection: 'row', alignItems: 'center' },
  roleButtonText: { fontSize: 15, fontWeight: '800' },
  roleButtonSub: { fontSize: 12, marginTop: 2 },
  switchHeader: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  switchIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  switchTextContainer: { flex: 1, paddingRight: 8 },
  switchTitle: { fontSize: 16, fontWeight: '700' },
  switchDescription: { fontSize: 12, marginTop: 3 },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fef2f2',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fecaca',
    marginTop: 10,
  },
  logoutText: { color: '#ef4444', fontSize: 15, fontWeight: '700', marginLeft: 8 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: { borderRadius: 16, padding: 20, borderWidth: 1 },
  modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 4 },
  modalSub: { fontSize: 13, marginBottom: 14 },
  input: { borderRadius: 10, padding: 12, marginBottom: 12, borderWidth: 1 },
  modalButtons: { flexDirection: 'row', gap: 10, marginTop: 6 },
  modalBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center' },
});