import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Parking Spot — Book Verified Private Parking',
  description: 'A two-sided marketplace for renting and booking private parking spaces by the hour.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
