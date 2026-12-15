# Simulation Lab

machine.ts generates a Z-axis assembly with ten selectable groups. It batches repeated geometry by part and finish. Motor.tsx uses React Three Fiber, a local PMREM environment and Drei OrbitControls. Component displacements interpolate from absolute offsets. A clipping plane reveals internals. Selection works through raycasting or a native component selector.

The lab polls /api/v1/simulation/active once a second to recover configuration and elapsed time. Session-scoped PATCH requests serialize changes. WebSocket frames must match the active acquisition ID before use. Simulation rendering integrates RPM times 2 pi divided by 60, scaled by playback speed and divided by 30 for readability. FastAPI performs signal generation, DSP and inference. React updates telemetry separately from frame transforms.

Machine view uses browser-local template assignment by asset ID. It displays the last available asset-level measurements, source and a maintenance link. It does not infer physical location from a sensor reading.
