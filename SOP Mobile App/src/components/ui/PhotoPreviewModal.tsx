import { X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppLoader } from './AppLoader';
import { getSignedPhotoUrl } from '../../api/photos';
import { useTheme } from '../../hooks/useTheme';
import { RADIUS } from '../../theme/tokens';

export function PhotoPreviewModal({
  photoPath,
  title,
  onClose,
}: {
  photoPath: string | null;
  title?: string;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!photoPath) {
      setUrl(null);
      setError(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    getSignedPhotoUrl(photoPath)
      .then((signed) => {
        if (active) setUrl(signed);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load photo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [photoPath]);

  return (
    <Modal visible={Boolean(photoPath)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.header}>
            <Text numberOfLines={1} style={[styles.title, { color: colors.ink }]}>
              {title || 'Completion photo'}
            </Text>
            <Pressable
              accessibilityLabel="Close photo preview"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>
          <View style={[styles.imageBox, { backgroundColor: colors.secondary }]}>
            {loading ? (
              <AppLoader variant="circle" size={38} label="Loading photo..." />
            ) : error ? (
              <Text style={[styles.error, { color: colors.missed }]}>{error}</Text>
            ) : url ? (
              <Image source={{ uri: url }} style={styles.image} resizeMode="contain" />
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 27, 31, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    marginRight: 8,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageBox: {
    height: 320,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  error: {
    padding: 16,
    textAlign: 'center',
    fontSize: 13,
  },
});
