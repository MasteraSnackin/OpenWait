# OpenWait product pack

Read these documents in order:

1. [MVP scope](./01_MVP_SCOPE.md) — the smallest credible real-patient pilot, non-goals, launch gates and decisions required from eMed.
2. [Product specification](./02_PRODUCT_SPEC.md) — intended purpose, journeys, requirements, state model, data, AI boundaries, safety, integration, testing and rollout.
3. [Patient and GP demo playbook](./03_DEMO_PLAYBOOK.md) — a 90-second executive route, eight-minute expanded route, safety-stop route and recovery guide.
4. [MVP traceability and build plan](./04_TRACEABILITY.md) — what the prototype proves, what production still needs and the recommended delivery epics.

The browser application is an expanded synthetic demonstrator. It now persists bounded assignment, evidence-gate and decline state, one compact typed observation, medication, appointment-support and access-preference state; lets a clinician acknowledge callback or reschedule handling without claiming fulfilment; refreshes patient status; tests local appointment devices; and derives honest single-case journey measures. The executable test-data pack contains 20 fictional fixtures.

It is not connected to eMed, the NHS App, Rapid Health, GP Connect, a clinical record, a workforce roster, a real appointment queue, telephony, booking, interpreter services or a production notification provider. Page-level browser alerts work only while the page remains open. Full WCAG assurance, representative user research, cohort equality analytics and real-patient clinical validation remain outstanding.
