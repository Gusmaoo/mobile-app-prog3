// Aviso que aparece no topo da tela. Mesma assinatura do Alert.alert(título, mensagem),
// mas também funciona na web. Obs.: fica ATRÁS de um <Modal> aberto; ali use Alert.
import React, { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';

import { COLORS } from '../styles/theme';

let mostrar = () => {};

export const notify = (titulo, mensagem) => mostrar({ titulo, mensagem });

export function ToastHost() {
  const [toast, setToast] = useState(null);

  useEffect(() => {
    mostrar = setToast;
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;

  const problema = /erro|atenção|negada|não foi/i.test(toast.titulo);

  return (
    <Pressable
      onPress={() => setToast(null)}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.toast, { borderLeftColor: problema ? COLORS.danger : COLORS.primary }]}
    >
      <Text style={styles.titulo}>{toast.titulo}</Text>
      <Text style={styles.mensagem}>{toast.mensagem}</Text>
    </Pressable>
  );
}

const styles = {
  toast: {
    position: 'absolute',
    top: 48,
    left: 14,
    right: 14,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderLeftWidth: 5,
    borderRadius: 10,
    padding: 13,
    elevation: 6,
    zIndex: 10,
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
  },
  titulo: { color: COLORS.text, fontWeight: '800' },
  mensagem: { color: COLORS.muted, marginTop: 3 }
};
