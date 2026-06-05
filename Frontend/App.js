import AsyncStorage from "@react-native-async-storage/async-storage";
import { CameraView, useCameraPermissions } from "expo-camera";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

const DEFAULT_BACKEND_URL = "ws://10.0.0.10:8000/ws/frames";
const FRAME_INTERVAL_MS = 900;
const SAVED_GAMES_KEY = "hitscor.savedGames.v1";

const PLAY_STYLES = [
  { id: "501", label: "501", mode: "countdown", startScore: 501 },
  { id: "301", label: "301", mode: "countdown", startScore: 301 },
  { id: "count-up", label: "Count Up", mode: "countup", startScore: 0 },
];

const quickScores = [26, 41, 45, 60, 81, 100, 140, 180];

function createPlayer(name, index, startScore) {
  return {
    id: `${Date.now()}-${index}-${Math.random().toString(16).slice(2)}`,
    name: name.trim() || `Player ${index + 1}`,
    score: startScore,
  };
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default function App() {
  const cameraRef = useRef(null);
  const socketRef = useRef(null);
  const intervalRef = useRef(null);

  const [permission, requestPermission] = useCameraPermissions();
  const [backendUrl, setBackendUrl] = useState(DEFAULT_BACKEND_URL);
  const [cameraReady, setCameraReady] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [connectionState, setConnectionState] = useState("idle");
  const [lastResult, setLastResult] = useState(null);

  const [activeTab, setActiveTab] = useState("game");
  const [selectedStyle, setSelectedStyle] = useState(PLAY_STYLES[0]);
  const [playerName, setPlayerName] = useState("");
  const [players, setPlayers] = useState([
    createPlayer("Player 1", 0, PLAY_STYLES[0].startScore),
    createPlayer("Player 2", 1, PLAY_STYLES[0].startScore),
  ]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [scoreInput, setScoreInput] = useState("");
  const [history, setHistory] = useState([]);
  const [savedGames, setSavedGames] = useState([]);
  const [selectedGame, setSelectedGame] = useState(null);
  const [manualEditsOpen, setManualEditsOpen] = useState(false);

  const currentPlayer = players[turnIndex] ?? players[0];
  const winner = useMemo(() => {
    if (selectedStyle.mode !== "countdown") {
      return null;
    }
    return players.find((player) => player.score === 0) ?? null;
  }, [players, selectedStyle.mode]);

  const stopStreaming = useCallback(() => {
    setIsStreaming(false);
    setConnectionState("idle");

    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
  }, []);

  useEffect(() => stopStreaming, [stopStreaming]);

  useEffect(() => {
    AsyncStorage.getItem(SAVED_GAMES_KEY)
      .then((value) => {
        if (value) {
          setSavedGames(JSON.parse(value));
        }
      })
      .catch(() => setSavedGames([]));
  }, []);

  const persistGames = useCallback(async (nextGames) => {
    setSavedGames(nextGames);
    await AsyncStorage.setItem(SAVED_GAMES_KEY, JSON.stringify(nextGames));
  }, []);

  const resetScoresForStyle = useCallback((style) => {
    setSelectedStyle(style);
    setPlayers((current) =>
      current.map((player) => ({ ...player, score: style.startScore }))
    );
    setTurnIndex(0);
    setHistory([]);
    setScoreInput("");
  }, []);

  const addPlayer = useCallback(() => {
    const nextName = playerName.trim();
    if (!nextName) {
      return;
    }

    setPlayers((current) => [
      ...current,
      createPlayer(nextName, current.length, selectedStyle.startScore),
    ]);
    setPlayerName("");
  }, [playerName, selectedStyle.startScore]);

  const removePlayer = useCallback((playerId) => {
    setPlayers((current) => {
      if (current.length <= 1) {
        return current;
      }
      const nextPlayers = current.filter((player) => player.id !== playerId);
      setTurnIndex((index) => Math.min(index, nextPlayers.length - 1));
      return nextPlayers;
    });
  }, []);

  const movePlayer = useCallback((index, direction) => {
    setPlayers((current) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= current.length) {
        return current;
      }

      const nextPlayers = [...current];
      const [moved] = nextPlayers.splice(index, 1);
      nextPlayers.splice(targetIndex, 0, moved);
      setTurnIndex((currentTurn) => {
        if (currentTurn === index) {
          return targetIndex;
        }
        if (currentTurn === targetIndex) {
          return index;
        }
        return currentTurn;
      });
      return nextPlayers;
    });
  }, []);

  const updatePlayerScore = useCallback((playerId, value) => {
    const parsed = Number.parseInt(value, 10);
    setPlayers((current) =>
      current.map((player) =>
        player.id === playerId
          ? { ...player, score: Number.isNaN(parsed) ? 0 : parsed }
          : player
      )
    );
  }, []);

  const logScore = useCallback(
    (rawScore = scoreInput) => {
      if (!currentPlayer || winner) {
        return;
      }

      const points = Number.parseInt(String(rawScore), 10);
      if (Number.isNaN(points) || points < 0 || points > 180) {
        Alert.alert("Invalid score", "Enter a score from 0 to 180.");
        return;
      }

      let bust = false;
      let nextScore =
        selectedStyle.mode === "countdown"
          ? currentPlayer.score - points
          : currentPlayer.score + points;

      if (selectedStyle.mode === "countdown" && nextScore < 0) {
        bust = true;
        nextScore = currentPlayer.score;
      }

      setPlayers((current) =>
        current.map((player, index) =>
          index === turnIndex ? { ...player, score: nextScore } : player
        )
      );
      setHistory((current) => [
        {
          id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
          playerId: currentPlayer.id,
          playerName: currentPlayer.name,
          points,
          scoreAfter: nextScore,
          bust,
          createdAt: new Date().toISOString(),
        },
        ...current,
      ]);
      setTurnIndex((turn) => (turn + 1) % players.length);
      setScoreInput("");
    },
    [currentPlayer, players.length, scoreInput, selectedStyle.mode, turnIndex, winner]
  );

  const undoLastThrow = useCallback(() => {
    const [lastThrow, ...rest] = history;
    if (!lastThrow) {
      return;
    }

    const previousScore =
      selectedStyle.mode === "countdown"
        ? lastThrow.scoreAfter + (lastThrow.bust ? 0 : lastThrow.points)
        : lastThrow.scoreAfter - lastThrow.points;

    setPlayers((current) =>
      current.map((player) =>
        player.id === lastThrow.playerId
          ? { ...player, score: previousScore }
          : player
      )
    );
    const previousTurn = players.findIndex((player) => player.id === lastThrow.playerId);
    setTurnIndex(previousTurn >= 0 ? previousTurn : 0);
    setHistory(rest);
  }, [history, players, selectedStyle.mode]);

  const saveCurrentGame = useCallback(async () => {
    const snapshot = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      savedAt: new Date().toISOString(),
      style: selectedStyle,
      players,
      turnIndex,
      history,
      winnerName: winner?.name ?? null,
    };
    await persistGames([snapshot, ...savedGames]);
    setActiveTab("saved");
  }, [history, persistGames, players, savedGames, selectedStyle, turnIndex, winner]);

  const loadSavedGame = useCallback((game) => {
    setSelectedStyle(game.style);
    setPlayers(game.players);
    setTurnIndex(Math.min(game.turnIndex, game.players.length - 1));
    setHistory(game.history ?? []);
    setSelectedGame(null);
    setActiveTab("game");
  }, []);

  const deleteSavedGame = useCallback(
    async (gameId) => {
      const nextGames = savedGames.filter((game) => game.id !== gameId);
      await persistGames(nextGames);
      setSelectedGame(null);
    },
    [persistGames, savedGames]
  );

  const captureAndSendFrame = useCallback(async () => {
    if (
      !cameraReady ||
      !cameraRef.current ||
      socketRef.current?.readyState !== WebSocket.OPEN
    ) {
      return;
    }

    try {
      const photo = await cameraRef.current.takePictureAsync({
        base64: true,
        imageType: "jpg",
        quality: 0.35,
        skipProcessing: true,
      });

      if (!photo?.base64) {
        setConnectionState("capture error: no image data");
        return;
      }

      socketRef.current.send(
        JSON.stringify({
          image: photo.base64,
          capturedAt: Date.now(),
        })
      );
    } catch (error) {
      setConnectionState(`capture error: ${error.message}`);
    }
  }, [cameraReady]);

  const startStreaming = useCallback(() => {
    if (!backendUrl.startsWith("ws://") && !backendUrl.startsWith("wss://")) {
      setConnectionState("backend URL must start with ws:// or wss://");
      return;
    }

    setConnectionState("connecting");
    const socket = new WebSocket(backendUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      setIsStreaming(true);
      setConnectionState("streaming");
      intervalRef.current = setInterval(captureAndSendFrame, FRAME_INTERVAL_MS);
    };

    socket.onmessage = (event) => {
      try {
        setLastResult(JSON.parse(event.data));
      } catch {
        setLastResult({ message: event.data });
      }
    };

    socket.onerror = () => {
      setConnectionState("socket error");
    };

    socket.onclose = () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setIsStreaming(false);
      setConnectionState("closed");
    };
  }, [backendUrl, captureAndSendFrame]);

  if (!permission) {
    return <View style={styles.centered} />;
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.centered}>
        <StatusBar style="light" />
        <Text style={styles.appTitle}>HitScor</Text>
        <Text style={styles.body}>Camera access is needed to track darts.</Text>
        <Pressable style={styles.primaryButton} onPress={requestPermission}>
          <Text style={styles.primaryButtonText}>Allow Camera</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View>
          <Text style={styles.appTitle}>HitScor</Text>
          <Text style={styles.subtitle}>
            {winner ? `${winner.name} finished` : `${currentPlayer?.name}'s turn`}
          </Text>
        </View>
        <Pressable style={styles.saveButton} onPress={saveCurrentGame}>
          <Text style={styles.buttonText}>Save</Text>
        </Pressable>
      </View>

      <View style={styles.tabs}>
        {["game", "camera", "saved"].map((tab) => (
          <Pressable
            key={tab}
            style={[styles.tab, activeTab === tab && styles.activeTab]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>
              {tab[0].toUpperCase() + tab.slice(1)}
            </Text>
          </Pressable>
        ))}
      </View>

      {activeTab === "game" && (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Play Style</Text>
            <View style={styles.segmented}>
              {PLAY_STYLES.map((style) => (
                <Pressable
                  key={style.id}
                  style={[
                    styles.segment,
                    selectedStyle.id === style.id && styles.activeSegment,
                  ]}
                  onPress={() => resetScoresForStyle(style)}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      selectedStyle.id === style.id && styles.activeSegmentText,
                    ]}
                  >
                    {style.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Players</Text>
            <View style={styles.addRow}>
              <TextInput
                value={playerName}
                onChangeText={setPlayerName}
                placeholder="Player name"
                placeholderTextColor="#7f8b99"
                style={[styles.input, styles.addInput]}
              />
              <Pressable style={styles.primaryButton} onPress={addPlayer}>
                <Text style={styles.primaryButtonText}>Add</Text>
              </Pressable>
            </View>
            {players.map((player, index) => (
              <View
                key={player.id}
                style={[
                  styles.playerRow,
                  index === turnIndex && styles.currentPlayerRow,
                ]}
              >
                <View style={styles.playerInfo}>
                  <Text style={styles.playerName}>
                    {index + 1}. {player.name}
                  </Text>
                  <Text style={styles.playerMeta}>
                    {index === turnIndex ? "Throwing now" : "Waiting"}
                  </Text>
                </View>
                <Text style={styles.playerScore}>{player.score}</Text>
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Score Entry</Text>
            {winner ? (
              <Text style={styles.winnerText}>{winner.name} wins this leg.</Text>
            ) : (
              <>
                <View style={styles.scoreEntry}>
                  <TextInput
                    value={scoreInput}
                    onChangeText={setScoreInput}
                    keyboardType="number-pad"
                    placeholder="0-180"
                    placeholderTextColor="#7f8b99"
                    style={[styles.input, styles.scoreInput]}
                  />
                  <Pressable style={styles.primaryButton} onPress={() => logScore()}>
                    <Text style={styles.primaryButtonText}>Log</Text>
                  </Pressable>
                </View>
                <View style={styles.quickGrid}>
                  {quickScores.map((score) => (
                    <Pressable
                      key={score}
                      style={styles.quickButton}
                      onPress={() => logScore(score)}
                    >
                      <Text style={styles.quickButtonText}>{score}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
            <View style={styles.actionRow}>
              <Pressable style={styles.secondaryButton} onPress={undoLastThrow}>
                <Text style={styles.secondaryButtonText}>Undo</Text>
              </Pressable>
              <Pressable
                style={styles.secondaryButton}
                onPress={() => setManualEditsOpen(true)}
              >
                <Text style={styles.secondaryButtonText}>Edit Order & Scores</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Throw Log</Text>
            {history.length === 0 ? (
              <Text style={styles.emptyText}>No scores logged yet.</Text>
            ) : (
              history.slice(0, 12).map((throwItem) => (
                <View key={throwItem.id} style={styles.historyRow}>
                  <Text style={styles.historyText}>
                    {throwItem.playerName}: {throwItem.points}
                    {throwItem.bust ? " bust" : ""}
                  </Text>
                  <Text style={styles.historyScore}>{throwItem.scoreAfter}</Text>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      )}

      {activeTab === "camera" && (
        <View style={styles.cameraScreen}>
          <CameraView
            ref={cameraRef}
            style={styles.camera}
            facing="back"
            mode="picture"
            onCameraReady={() => setCameraReady(true)}
          />
          <View style={styles.cameraOverlay}>
            <View style={styles.cameraTopBar}>
              <View>
                <Text style={styles.sectionTitle}>Camera Tracker</Text>
                <Text style={styles.status}>{connectionState}</Text>
              </View>
              <Pressable
                style={[styles.streamButton, isStreaming && styles.stopButton]}
                onPress={isStreaming ? stopStreaming : startStreaming}
              >
                <Text style={styles.buttonText}>{isStreaming ? "Stop" : "Start"}</Text>
              </Pressable>
            </View>
            <View style={styles.reticle}>
              <View style={styles.reticleRing} />
            </View>
            <View style={styles.cameraPanel}>
              <Text style={styles.label}>Backend WebSocket</Text>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                onChangeText={setBackendUrl}
                placeholder="ws://LAN_IP:8000/ws/frames"
                placeholderTextColor="#7f8b99"
                style={styles.input}
                value={backendUrl}
              />
              <View style={styles.resultRow}>
                <Text style={styles.resultLabel}>Board</Text>
                <Text style={styles.resultValue}>
                  {lastResult?.board_detected ? "detected" : "waiting"}
                </Text>
              </View>
              <View style={styles.resultRow}>
                <Text style={styles.resultLabel}>Dart tip</Text>
                <Text style={styles.resultValue}>
                  {lastResult?.dart_tip ? lastResult.dart_tip.join(", ") : "none"}
                </Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {activeTab === "saved" && (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Saved Games</Text>
            {savedGames.length === 0 ? (
              <Text style={styles.emptyText}>Saved games will appear here.</Text>
            ) : (
              savedGames.map((game) => (
                <Pressable
                  key={game.id}
                  style={styles.savedGameRow}
                  onPress={() => setSelectedGame(game)}
                >
                  <View>
                    <Text style={styles.playerName}>
                      {game.style.label} with {game.players.length} players
                    </Text>
                    <Text style={styles.playerMeta}>{formatDate(game.savedAt)}</Text>
                  </View>
                  <Text style={styles.savedWinner}>{game.winnerName ?? "Open"}</Text>
                </Pressable>
              ))
            )}
          </View>
        </ScrollView>
      )}

      <Modal visible={manualEditsOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalPanel}>
            <Text style={styles.sectionTitle}>Edit Order & Scores</Text>
            <ScrollView>
              {players.map((player, index) => (
                <View key={player.id} style={styles.editRow}>
                  <View style={styles.orderControls}>
                    <Pressable style={styles.iconButton} onPress={() => movePlayer(index, -1)}>
                      <Text style={styles.iconButtonText}>Up</Text>
                    </Pressable>
                    <Pressable style={styles.iconButton} onPress={() => movePlayer(index, 1)}>
                      <Text style={styles.iconButtonText}>Down</Text>
                    </Pressable>
                  </View>
                  <View style={styles.editFields}>
                    <TextInput
                      value={player.name}
                      onChangeText={(value) =>
                        setPlayers((current) =>
                          current.map((item) =>
                            item.id === player.id ? { ...item, name: value } : item
                          )
                        )
                      }
                      style={styles.input}
                    />
                    <TextInput
                      value={String(player.score)}
                      onChangeText={(value) => updatePlayerScore(player.id, value)}
                      keyboardType="number-pad"
                      style={styles.input}
                    />
                  </View>
                  <Pressable
                    style={styles.removeButton}
                    onPress={() => removePlayer(player.id)}
                  >
                    <Text style={styles.removeButtonText}>Remove</Text>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
            <Pressable
              style={styles.primaryButton}
              onPress={() => setManualEditsOpen(false)}
            >
              <Text style={styles.primaryButtonText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={!!selectedGame} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalPanel}>
            {selectedGame && (
              <>
                <Text style={styles.sectionTitle}>
                  {selectedGame.style.label} - {formatDate(selectedGame.savedAt)}
                </Text>
                {selectedGame.players.map((player) => (
                  <View key={player.id} style={styles.resultRow}>
                    <Text style={styles.resultLabel}>{player.name}</Text>
                    <Text style={styles.resultValue}>{player.score}</Text>
                  </View>
                ))}
                <View style={styles.actionRow}>
                  <Pressable
                    style={styles.primaryButton}
                    onPress={() => loadSavedGame(selectedGame)}
                  >
                    <Text style={styles.primaryButtonText}>Load</Text>
                  </Pressable>
                  <Pressable
                    style={styles.removeButton}
                    onPress={() => deleteSavedGame(selectedGame.id)}
                  >
                    <Text style={styles.removeButtonText}>Delete</Text>
                  </Pressable>
                </View>
                <Pressable
                  style={styles.secondaryButton}
                  onPress={() => setSelectedGame(null)}
                >
                  <Text style={styles.secondaryButtonText}>Close</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#080b0f",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
    backgroundColor: "#080b0f",
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 12,
  },
  appTitle: {
    color: "#f6f8fb",
    fontSize: 30,
    fontWeight: "900",
  },
  subtitle: {
    color: "#9eaab7",
    fontSize: 14,
    marginTop: 2,
  },
  tabs: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  tab: {
    alignItems: "center",
    backgroundColor: "#121922",
    borderColor: "#263445",
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    height: 40,
    justifyContent: "center",
  },
  activeTab: {
    backgroundColor: "#d6f3df",
    borderColor: "#d6f3df",
  },
  tabText: {
    color: "#c8d0d9",
    fontSize: 14,
    fontWeight: "800",
  },
  activeTabText: {
    color: "#102016",
  },
  content: {
    gap: 14,
    padding: 18,
    paddingBottom: 36,
  },
  section: {
    backgroundColor: "#101820",
    borderColor: "#223041",
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  sectionTitle: {
    color: "#f6f8fb",
    fontSize: 18,
    fontWeight: "900",
  },
  body: {
    color: "#c8d0d9",
    fontSize: 16,
    textAlign: "center",
  },
  segmented: {
    flexDirection: "row",
    gap: 8,
  },
  segment: {
    alignItems: "center",
    backgroundColor: "#0b1118",
    borderColor: "#2a3948",
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    height: 42,
    justifyContent: "center",
  },
  activeSegment: {
    backgroundColor: "#14b86a",
    borderColor: "#14b86a",
  },
  segmentText: {
    color: "#c8d0d9",
    fontSize: 14,
    fontWeight: "800",
  },
  activeSegmentText: {
    color: "#ffffff",
  },
  addRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  addInput: {
    flex: 1,
  },
  input: {
    backgroundColor: "#0b1118",
    borderColor: "#2a3948",
    borderRadius: 6,
    borderWidth: 1,
    color: "#f6f8fb",
    fontSize: 15,
    minHeight: 42,
    paddingHorizontal: 10,
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: "#14b86a",
    borderRadius: 8,
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  saveButton: {
    alignItems: "center",
    backgroundColor: "#2b6fee",
    borderRadius: 8,
    height: 42,
    justifyContent: "center",
    minWidth: 76,
    paddingHorizontal: 14,
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "900",
  },
  buttonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900",
  },
  playerRow: {
    alignItems: "center",
    backgroundColor: "#0b1118",
    borderColor: "#1d2a38",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 64,
    padding: 12,
  },
  currentPlayerRow: {
    borderColor: "#14b86a",
  },
  playerInfo: {
    flex: 1,
    paddingRight: 10,
  },
  playerName: {
    color: "#f6f8fb",
    fontSize: 16,
    fontWeight: "900",
  },
  playerMeta: {
    color: "#9eaab7",
    fontSize: 12,
    marginTop: 3,
  },
  playerScore: {
    color: "#f6f8fb",
    fontSize: 28,
    fontWeight: "900",
  },
  scoreEntry: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  scoreInput: {
    flex: 1,
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
  },
  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  quickButton: {
    alignItems: "center",
    backgroundColor: "#182434",
    borderRadius: 8,
    height: 40,
    justifyContent: "center",
    width: "23%",
  },
  quickButtonText: {
    color: "#f6f8fb",
    fontSize: 14,
    fontWeight: "900",
  },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  secondaryButton: {
    alignItems: "center",
    backgroundColor: "#182434",
    borderColor: "#2a3948",
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  secondaryButtonText: {
    color: "#d6f3df",
    fontSize: 14,
    fontWeight: "900",
  },
  winnerText: {
    color: "#d6f3df",
    fontSize: 18,
    fontWeight: "900",
  },
  emptyText: {
    color: "#9eaab7",
    fontSize: 14,
  },
  historyRow: {
    alignItems: "center",
    borderTopColor: "#223041",
    borderTopWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 10,
  },
  historyText: {
    color: "#c8d0d9",
    flex: 1,
    fontSize: 14,
  },
  historyScore: {
    color: "#f6f8fb",
    fontSize: 14,
    fontWeight: "900",
  },
  cameraScreen: {
    flex: 1,
  },
  camera: {
    ...StyleSheet.absoluteFillObject,
  },
  cameraOverlay: {
    flex: 1,
    justifyContent: "space-between",
    padding: 18,
  },
  cameraTopBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  status: {
    color: "#c8d0d9",
    fontSize: 13,
    marginTop: 2,
  },
  streamButton: {
    alignItems: "center",
    backgroundColor: "#14b86a",
    borderRadius: 8,
    height: 42,
    justifyContent: "center",
    minWidth: 78,
    paddingHorizontal: 14,
  },
  stopButton: {
    backgroundColor: "#d94b4b",
  },
  reticle: {
    alignItems: "center",
    justifyContent: "center",
  },
  reticleRing: {
    aspectRatio: 1,
    borderColor: "rgba(255, 255, 255, 0.82)",
    borderRadius: 999,
    borderWidth: 2,
    width: "72%",
  },
  cameraPanel: {
    backgroundColor: "rgba(7, 11, 15, 0.9)",
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 8,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  label: {
    color: "#c8d0d9",
    fontSize: 12,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  resultRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 34,
  },
  resultLabel: {
    color: "#9eaab7",
    fontSize: 14,
  },
  resultValue: {
    color: "#f6f8fb",
    flexShrink: 1,
    fontSize: 14,
    fontWeight: "900",
    textAlign: "right",
  },
  savedGameRow: {
    alignItems: "center",
    backgroundColor: "#0b1118",
    borderColor: "#1d2a38",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 64,
    padding: 12,
  },
  savedWinner: {
    color: "#d6f3df",
    flexShrink: 1,
    fontSize: 14,
    fontWeight: "900",
    textAlign: "right",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.62)",
    justifyContent: "flex-end",
  },
  modalPanel: {
    backgroundColor: "#101820",
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    gap: 14,
    maxHeight: "86%",
    padding: 18,
  },
  editRow: {
    borderTopColor: "#223041",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 10,
    paddingVertical: 12,
  },
  orderControls: {
    gap: 8,
    width: 62,
  },
  iconButton: {
    alignItems: "center",
    backgroundColor: "#182434",
    borderRadius: 6,
    height: 34,
    justifyContent: "center",
  },
  iconButtonText: {
    color: "#d6f3df",
    fontSize: 12,
    fontWeight: "900",
  },
  editFields: {
    flex: 1,
    gap: 8,
  },
  removeButton: {
    alignItems: "center",
    backgroundColor: "#3a1f25",
    borderColor: "#d94b4b",
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  removeButtonText: {
    color: "#ffb3b3",
    fontSize: 13,
    fontWeight: "900",
  },
});
