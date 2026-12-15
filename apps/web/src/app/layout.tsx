import type { Metadata } from 'next';
import './globals.css';
import { Footer } from '@/components/Footer';

export const metadata: Metadata = {
  title: 'City Parking India — Find Your Spot. Book Your Space. Earn from Your Space.',
  description: 'Technology-enabled marketplace for booking and monetizing verified residential & commercial parking spaces across India.',
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col antialiased bg-slate-50">
        <div className="flex-1">{children}</div>
        <Footer />
      </body>
    </html>
  );
}
