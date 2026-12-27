import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

const LOGO_SOURCE = require('../../../assets/logo-mark.png');

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size * 0.26,
        },
      ]}
    >
      <Image
        source={LOGO_SOURCE}
        accessibilityLabel="DailyOps"
        style={{ width: size, height: size }}
        resizeMode="cover"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: '#082A33',
    borderWidth: 1,
    borderColor: 'rgba(232, 163, 23, 0.35)',
  },
});
