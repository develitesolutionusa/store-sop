import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <View style={[styles.wrap, { width: size, height: size, borderRadius: size * 0.26 }]}>
      <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <Rect width="40" height="40" rx="10" fill="#10303A" />
        <Rect x="10" y="9" width="20" height="22" rx="4" stroke="#E8A317" strokeWidth="2.4" />
        <Path
          d="M15.5 20.5L18.5 23.5L25 16.5"
          stroke="#F2BC4B"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
  },
});
