import type { ReactNode } from 'react';

export default function LearningNote({
  topic,
  children,
}: {
  topic: string;
  children: ReactNode;
}) {
  return (
    <details className="learning-note">
      <summary>Jak to funguje? · {topic}</summary>
      {children}
    </details>
  );
}
