// Required by the App Router. The app itself is plain HTML + ES modules in public/; Next only adds
// the API and the server-side routes (app/**/route.js), so no page renders inside this layout.
export const metadata = { title: 'Birthday Surprise' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
