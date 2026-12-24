import * as ImagePicker from 'expo-image-picker';
import { Camera, FileText, ImageIcon, X } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { uploadCompletionPhotoFromUri } from '../../api/photos';
import { AppButton } from '../../components/ui/AppButton';
import { useTheme } from '../../hooks/useTheme';
import { parseMonthlySchedule } from '../../lib/time';
import { RADIUS } from '../../theme/tokens';
import type { Task } from '../../types/domain';

interface PickedAsset {
  uri: string;
  width?: number;
  height?: number;
}

export function CompletionModal({
  task,
  companyId,
  userId,
  storeDate,
  onClose,
  onSubmit,
}: {
  task: Task | null;
  companyId: string;
  userId: string;
  storeDate: string;
  onClose: () => void;
  onSubmit: (payload: { note: string | null; photoPath: string | null }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [note, setNote] = useState('');
  const [asset, setAsset] = useState<PickedAsset | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!task) return null;

  const pickFromCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Camera permission needed', 'Allow camera access in Settings to take a photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const a = result.assets[0];
      setAsset({ uri: a.uri, width: a.width, height: a.height });
      setError(null);
    }
  };

  const pickFromLibrary = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Photo permission needed',
        'Allow photo library access in Settings to choose an image.'
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const a = result.assets[0];
      setAsset({ uri: a.uri, width: a.width, height: a.height });
      setError(null);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    if (task.requires_note && !note.trim()) {
      setError('A note is required to complete this task.');
      return;
    }
    if (task.requires_photo && !asset) {
      setError('A photo is required to complete this task.');
      return;
    }

    setSubmitting(true);
    try {
      let photoPath: string | null = null;
      if (asset) {
        photoPath = await uploadCompletionPhotoFromUri({
          companyId,
          userId,
          storeDate,
          uri: asset.uri,
          width: asset.width,
          height: asset.height,
        });
      }
      await onSubmit({ note: note.trim() || null, photoPath });
      setNote('');
      setAsset(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={Boolean(task)} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16) + 12,
            },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.ink }]}>{task.title}</Text>
            <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>
          {(() => {
            const cleanInst = parseMonthlySchedule(task.instructions).cleanInstructions;
            return cleanInst ? (
              <Text style={[styles.desc, { color: colors.muted }]}>{cleanInst}</Text>
            ) : null;
          })()}

          <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
            {task.requires_photo ? (
              <View style={styles.section}>
                <View style={styles.labelRow}>
                  <Camera size={16} color={colors.saffron} />
                  <Text style={[styles.label, { color: colors.ink }]}>Photo proof (required)</Text>
                </View>
                <View style={styles.photoActions}>
                  <AppButton
                    label="Take photo"
                    variant="ghost"
                    size="sm"
                    onPress={pickFromCamera}
                    icon={<Camera size={15} color={colors.ink} />}
                    style={{ flex: 1 }}
                  />
                  <AppButton
                    label="Choose photo"
                    variant="ghost"
                    size="sm"
                    onPress={pickFromLibrary}
                    icon={<ImageIcon size={15} color={colors.ink} />}
                    style={{ flex: 1 }}
                  />
                </View>
                {asset ? (
                  <Image
                    source={{ uri: asset.uri }}
                    style={[styles.preview, { borderColor: colors.border }]}
                  />
                ) : null}
              </View>
            ) : null}

            <View style={styles.section}>
              <View style={styles.labelRow}>
                <FileText size={16} color={colors.saffron} />
                <Text style={[styles.label, { color: colors.ink }]}>
                  Note {task.requires_note ? '(required)' : '(optional)'}
                </Text>
              </View>
              <TextInput
                value={note}
                onChangeText={setNote}
                multiline
                maxLength={500}
                placeholder="e.g. Sanitizer at 200 ppm, fridge at 38°F"
                placeholderTextColor={colors.muted}
                style={[
                  styles.textarea,
                  { color: colors.ink, borderColor: colors.border, backgroundColor: colors.paper },
                ]}
              />
            </View>

            {error ? <Text style={[styles.error, { color: colors.missed }]}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.footer}>
            <AppButton label="Cancel" variant="ghost" onPress={onClose} disabled={submitting} style={{ flex: 1 }} />
            <AppButton label="Mark done" onPress={handleSubmit} loading={submitting} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 27, 31, 0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    padding: 20,
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desc: {
    fontSize: 13,
    marginBottom: 12,
  },
  section: {
    marginTop: 12,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  photoActions: {
    flexDirection: 'row',
    gap: 8,
  },
  preview: {
    width: '100%',
    height: 170,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginTop: 10,
  },
  textarea: {
    minHeight: 88,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  error: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
});
