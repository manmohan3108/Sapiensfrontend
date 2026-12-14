# Sapien feature controls

Creation forms expose a collapsed Advanced · Features section. The selected
Sapien's menu opens FeatureSettings on mobile and desktop. Search and groups keep
optional settings out of the normal chat interface.

FeatureGroups renders backend metadata; the frontend does not maintain a separate
engine or integration mapping. GET /api/features supplies creation defaults.
GET/POST /api/sapien/<id>/features reads and saves owner settings. Creation sends
feature_overrides through the existing create service. Save includes the previously
loaded overrides so another owner's changes cannot be silently overwritten.

Required features cannot be disabled. Dependency switches preserve child choices.
Backend validation and execution checks enforce selections; hiding a checkbox or
tool in this UI is not the permission boundary. Memories and accounts are retained.
Pending or attached simulations prevent edits, and already-started work may finish.

Both backend and frontend need deployment; the backend model field needs the normal
VM-generated migration. Verify creation, settings reload, stale edits, switching
Sapiens, narrow-screen scrolling and ordinary chat manually before release.