export const metadata = {
  title: "Mario Clone",
  description: "Simple Mario-like platformer on Canvas",
};

import "./globals.css";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
