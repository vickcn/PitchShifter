// app/layout.tsx
import './globals.css';
import React from 'react';

export const metadata = {
  title: 'PitchShifter',
  description: 'M0 validate test UI',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant">
      <body>{children}</body>
    </html>
  );
}