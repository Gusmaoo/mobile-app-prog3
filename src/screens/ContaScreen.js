import React, { useState } from 'react';
import { Image, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { api } from '../api';
import { notify } from '../components/Toast';
import { Button, Card, Field, PageTitle } from '../components/UI';

export default function ContaScreen({ user, onUpdate }) {
  const [nome, setNome] = useState(user.nome);
  const [telefone, setTelefone] = useState(user.telefone || '');
  const [totalAulas, setTotalAulas] = useState(String(user.total_aulas || ''));
  const [senhaAtual, setSenhaAtual] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');

  async function salvar(campos, mensagem) {
    try {
      const { usuario } = await api('/conta', { method: 'POST', body: JSON.stringify(campos) });
      onUpdate(usuario);
      notify('Sucesso', mensagem);
      return true;
    } catch (error) {
      notify('Erro', error.message);
      return false;
    }
  }

  async function trocarFoto() {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1]
      });
      if (r.canceled || !r.assets?.length) return;

      const contexto = ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 256 });
      const imagem = await contexto.renderAsync();
      const { base64 } = await imagem.saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG });

      await salvar({ foto: `data:image/jpeg;base64,${base64}` }, 'Foto atualizada.');
    } catch {
      notify('Erro', 'Não foi possível carregar a foto.');
    }
  }

  async function trocarSenha() {
    const ok = await salvar({ senhaAtual, senha, confirmarSenha }, 'Senha alterada.');
    if (!ok) return;
    setSenhaAtual('');
    setSenha('');
    setConfirmarSenha('');
  }

  return (
    <View>
      <PageTitle title="Configurações da conta" subtitle={user.email} />

      <Card>
        {user.foto ? (
          <Image source={{ uri: user.foto }} style={{ width: 96, height: 96, borderRadius: 48, alignSelf: 'center' }} />
        ) : (
          <Text style={{ textAlign: 'center' }}>Sem foto de perfil</Text>
        )}
        <Button secondary onPress={trocarFoto}>Escolher foto</Button>
      </Card>

      <Card>
        <Field label="Nome completo" value={nome} onChangeText={setNome} />
        <Field label="Telefone" value={telefone} onChangeText={setTelefone} keyboardType="phone-pad" />
        <Button onPress={() => salvar({ nome, telefone }, 'Dados atualizados.')}>Salvar dados</Button>
      </Card>

      {user.tipo === 'professor' ? (
        <Card>
          <Field
            label={`Quantidade de aulas totais no ano (${user.disciplina})`}
            value={totalAulas}
            onChangeText={setTotalAulas}
            keyboardType="number-pad"
          />
          <Button onPress={() => salvar({ total_aulas: totalAulas }, 'Total de aulas atualizado.')}>
            Salvar total de aulas
          </Button>
        </Card>
      ) : null}

      <Card>
        <Field label="Senha atual" value={senhaAtual} onChangeText={setSenhaAtual} secureTextEntry />
        <Field label="Nova senha" value={senha} onChangeText={setSenha} secureTextEntry />
        <Field label="Confirmar nova senha" value={confirmarSenha} onChangeText={setConfirmarSenha} secureTextEntry />
        <Button onPress={trocarSenha}>Alterar senha</Button>
      </Card>
    </View>
  );
}
