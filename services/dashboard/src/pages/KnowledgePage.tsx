/**
 * Knowledge — the operator explanation of Armada's models and the carrier-board cast.
 *
 * A reference page, not a pipeline stage. The six pipeline destinations stay in their
 * teaching order; this page sits after them.
 */

import { PageHeader } from '../components/AppShell';
import { KNOWLEDGE_SECTIONS } from '../lib/knowledge';

export function KnowledgePage() {
  return (
    <>
      <PageHeader title="Knowledge" />
      <p className="text-body" style={{ color: 'var(--fg-muted)', maxWidth: '72ch' }}>
        Armada specializes a small language model for a domain, then pairs that model with an
        agent. The sections below explain the models, the carrier-board cast, and the limits of
        this build.
      </p>
      <div className="knowledge-grid">
        {KNOWLEDGE_SECTIONS.map((section) => (
          <section key={section.id} className="knowledge-card">
            <h2 className="text-section" style={{ margin: '0 0 var(--space-2)' }}>
              {section.title}
            </h2>
            {section.body.map((paragraph) => (
              <p key={paragraph} className="text-body-sm" style={{ margin: '0 0 var(--space-2)' }}>
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
