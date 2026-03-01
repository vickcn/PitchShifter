// app/page.tsx
import Link from 'next/link';

export default function HomePage() {
  return (
    <main style={{ padding: 24, fontFamily: 'system-ui', maxWidth: 820, margin: '0 auto' }}>
      <h1>PitchShifter</h1>
      <p>先跑 M0 測試頁：</p>
      <ul>
        <li>
          <Link href="/test/m0">/test/m0</Link>
        </li>
        <li>
          <Link href="/test/worker">/test/worker</Link>
        </li>
        <li>
          <Link href="/test/pitch">/test/pitch</Link>
        </li>
      </ul>
    </main>
  );
}
