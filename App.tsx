// Em App.tsx

import React from 'react';
import {
  View,
  Button,
  StyleSheet,
  Alert,
  Platform, // Importado para checar o sistema (Android)
} from 'react-native';
import notifee, {
  AndroidImportance,
  EventType,
} from '@notifee/react-native';

// ====================================================================
// LÓGICA DO BACKGROUND (HEADLESS JS)
// ====================================================================

/**
 * Esta é a função que fará o "trabalho pesado".
 * Ela rodará em um contexto separado (Headless JS)
 * mesmo se o app for fechado.
 */
const onForegroundEvent = async () => {
  console.log('A tarefa de background foi iniciada...');

  // Simula uma tarefa longa (um contador)
  // A cada 5 segundos, atualiza a notificação
  for (let i = 0; true; i++) {
    try {
      console.log(`Tarefa rodando, contagem: ${i}`);
      // Atualiza a notificação existente
      await notifee.displayNotification({
        id: 'tarefa-123', // ID Fixo para ATUALIZAR a notificação
        title: 'Tarefa em Execução',
        body: `Contagem atual: ${i}`,
        android: {
          channelId: 'tarefa-channel',
          asForegroundService: true,
          importance: AndroidImportance.DEFAULT,
          ongoing: true, // Torna a notificação persistente
          progress: {
            indeterminate: true, // Barra de progresso "carregando"
          },
        },
      });

      // Espera 5 segundos antes da próxima iteração
      // Este é o passo que "dorme" se a otimização de bateria
      // não estiver desabilitada.
      await new Promise(resolve => setTimeout(resolve, 5000));
    } catch (err) {
      console.warn('Erro na tarefa de background:', err);
      // Se der um erro, espera 5s e tenta de novo
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
};

/**
 * Registra o serviço de foreground.
 * Isso deve ser feito fora do componente React, no escopo global.
 */
notifee.registerForegroundService(() => {
  return new Promise(resolve => {
    // Escuta por eventos (como o botão "Parar" da notificação)
    notifee.onBackgroundEvent(async ({ type, detail }) => {
      // Checa se o evento é um clique na ação "stop"
      if (
        type === EventType.ACTION_PRESS &&
        detail.pressAction?.id === 'stop'
      ) {
        console.log('Evento de "parar" recebido pela notificação.');
        // Para o serviço
        await notifee.stopForegroundService();
        // Resolve a promessa para finalizar a tarefa JS
        resolve();
      }
    });

    // Inicia a lógica da tarefa longa
    onForegroundEvent();
  });
});

// ====================================================================
// COMPONENTE REACT (UI)
// ====================================================================

function App(): React.JSX.Element {
  /**
   * Pede para o usuário desabilitar a otimização de bateria.
   * ESSENCIAL para a tarefa rodar em background no Android.
   */
  const requestBatteryOptimizations = async () => {
    if (Platform.OS !== 'android') {
      return;
    }

    try {
      // 1. Verificar se a otimização já está desabilitada
      const isBatteryOptimizationEnabled =
        await notifee.isBatteryOptimizationEnabled();

      if (!isBatteryOptimizationEnabled) {
        Alert.alert(
          'Permissão Concedida',
          'A otimização de bateria já está desabilitada para este app.',
        );
        return;
      }

      // 2. Se não estiver, pedir ao usuário para desabilitar
      Alert.alert(
        'Ação Necessária',
        'Para a tarefa funcionar corretamente em segundo plano (quando o app é fechado), precisamos que você desabilite a otimização de bateria.\n\nVocê será levado para as configurações. Por favor, encontre o "MinhaAppTask", clique nele e selecione "Não otimizar" ou "Irrestrito".',
        [
          {
            text: 'Cancelar',
            style: 'cancel',
          },
          {
            text: 'Abrir Configurações',
            onPress: async () => {
              // 3. Abre a tela de configurações do sistema
              //@ts-ignore
              await notifee.requestBatteryOptimizationSettings();
            },
          },
        ],
      );
    } catch (err) {
      console.error('Erro ao pedir otimização de bateria', err);
    }
  };

  /**
   * Função para INICIAR o serviço
   */
  const startTask = async () => {
    try {
      // 1. Pedir permissão de notificação (Android 13+)
      await notifee.requestPermission();

      // 2. Criar um "Canal" de notificação (Obrigatório no Android 8+)
      const channelId = await notifee.createChannel({
        id: 'tarefa-channel',
        name: 'Canal de Tarefas em Background',
        importance: AndroidImportance.DEFAULT,
      });

      // 3. Criar a notificação inicial e LIGAR o serviço
      await notifee.displayNotification({
        id: 'tarefa-123', // ID Fixo
        title: 'Tarefa em Execução',
        body: 'Iniciando a contagem...',
        android: {
          channelId: channelId,
          asForegroundService: true, // <-- A MÁGICA ACONTECE AQUI
          importance: AndroidImportance.DEFAULT,
          ongoing: true, // Notificação não pode ser deslizada
          pressAction: {
            id: 'default', // Abre o app ao clicar
          },
          actions: [
            // Adiciona um botão de "Parar" na própria notificação
            {
              title: 'Parar Tarefa',
              pressAction: {
                id: 'stop', // Este ID será capturado no 'onBackgroundEvent'
              },
            },
          ],
        },
      });

      Alert.alert('Serviço Iniciado', 'A tarefa está rodando em background.');
    } catch (err) {
      console.error(err);
      Alert.alert('Erro', 'Não foi possível iniciar o serviço.');
    }
  };

  /**
   * Função para PARAR o serviço
   */
  const stopTask = async () => {
    try {
      // Isso irá parar o serviço e remover a notificação
      await notifee.stopForegroundService();
      Alert.alert('Serviço Parado', 'A tarefa foi interrompida.');
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <View style={styles.container}>
      <Button
        title="! Desabilitar Otimização de Bateria !"
        onPress={requestBatteryOptimizations}
        color="#ff8c00" // Laranja
      />
      <View style={styles.spacer} />
      <Button title="Iniciar Tarefa em Background" onPress={startTask} />
      <View style={styles.spacer} />
      <Button title="Parar Tarefa" onPress={stopTask} color="red" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#f0f0f0',
  },
  spacer: {
    height: 25,
  },
});

export default App;