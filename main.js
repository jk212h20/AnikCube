// === AnikCube – 21 Million Bead Cube Visualization ===
// Each face shows a different halving level. Removed blocks reveal the layer underneath.
// On load, removed blocks break off and fall with gravity.

(function () {
    'use strict';

    // --- Constants ---
    const GRID_SIZE = 276;
    const TEXTURE_SIZE = 2048;      // Higher res for visible grid
    const CUBE_WORLD_SIZE = 1.8;    // Three.js units for the cube
    const BEAD_COLOR_HEX = '#f7931a';
    const BEAD_COLOR_INT = 0xf7931a;
    const UNDER_COLOR_HEX = '#7a4a0d'; // Darker orange for under-layer (more contrast)
    const UNDER_COLOR_INT = 0x9e5c12;
    const BG_COLOR = 0x0a0a0a;

    // Halving levels – each face gets one (0-5 for 6 faces)
    // count: total removed squares, size: bead-units per square side
    // gridSide: squares arranged in gridSide × gridSide
    const HALVING_LEVELS = [
        { count: 1,    size: 64, gridSide: 1  },
        { count: 4,    size: 32, gridSide: 2  },
        { count: 16,   size: 16, gridSide: 4  },
        { count: 64,   size: 8,  gridSide: 8  },
        { count: 256,  size: 4,  gridSide: 16 },
        { count: 1024, size: 2,  gridSide: 32 },
    ];

    // Face definitions: axis, direction, and UV mapping
    // Three.js BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z
    const FACE_DEFS = [
        { axis: 'x', dir: +1, u: 'z', v: 'y', uFlip: -1, vFlip: 1  }, // +X
        { axis: 'x', dir: -1, u: 'z', v: 'y', uFlip: 1,  vFlip: 1  }, // -X
        { axis: 'y', dir: +1, u: 'x', v: 'z', uFlip: 1,  vFlip: -1 }, // +Y
        { axis: 'y', dir: -1, u: 'x', v: 'z', uFlip: 1,  vFlip: 1  }, // -Y
        { axis: 'z', dir: +1, u: 'x', v: 'y', uFlip: 1,  vFlip: 1  }, // +Z
        { axis: 'z', dir: -1, u: 'x', v: 'y', uFlip: -1, vFlip: 1  }, // -Z
    ];

    // --- Three.js Setup ---
    const container = document.getElementById('canvas-container');
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
        45, window.innerWidth / window.innerHeight, 0.1, 200
    );
    camera.position.set(0, 0, 4.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(BG_COLOR, 1);
    renderer.shadowMap.enabled = false;
    container.appendChild(renderer.domElement);

    // --- Lighting ---
    scene.add(new THREE.AmbientLight(0xffffff, 0.5));

    const dirLight1 = new THREE.DirectionalLight(0xfff0d0, 0.9);
    dirLight1.position.set(3, 4, 5);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0xd0a060, 0.3);
    dirLight2.position.set(-3, -2, -3);
    scene.add(dirLight2);

    // --- Generate Face Texture (base cube with grid + under-layer in cutouts) ---
    function generateFaceTexture(halvingLevel) {
        const canvas = document.createElement('canvas');
        canvas.width = TEXTURE_SIZE;
        canvas.height = TEXTURE_SIZE;
        const ctx = canvas.getContext('2d');

        const cellSize = TEXTURE_SIZE / GRID_SIZE;
        const level = HALVING_LEVELS[halvingLevel];

        // Fill gaps between beads (dark background showing through)
        ctx.fillStyle = '#1a0e02';
        ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);

        // Draw each bead as a slightly smaller filled rect (gap shows the dark bg)
        const gapPx = Math.max(1, cellSize * 0.15); // ~15% gap for visible separation
        for (let by = 0; by < GRID_SIZE; by++) {
            for (let bx = 0; bx < GRID_SIZE; bx++) {
                ctx.fillStyle = BEAD_COLOR_HEX;
                ctx.fillRect(
                    bx * cellSize + gapPx,
                    by * cellSize + gapPx,
                    cellSize - gapPx * 2,
                    cellSize - gapPx * 2
                );
            }
        }

        // Draw the removed squares – spaced apart by their own width
        // Stride = 2 * blockSize (one block + one gap of same size)
        const squareSizeBeads = level.size;
        const squareSizePx = squareSizeBeads * cellSize;
        const stride = squareSizeBeads * 2; // spacing = own width
        const totalSpan = level.gridSide > 1
            ? (level.gridSide - 1) * stride + squareSizeBeads
            : squareSizeBeads;
        const startBead = Math.floor((GRID_SIZE - totalSpan) / 2);

        // Draw each removed square individually
        for (let gy = 0; gy < level.gridSide; gy++) {
            for (let gx = 0; gx < level.gridSide; gx++) {
                const beadX = startBead + gx * stride;
                const beadY = startBead + gy * stride;
                const px = beadX * cellSize;
                const py = beadY * cellSize;

                // Dark gap background for under-layer cutout
                ctx.fillStyle = '#1a0e02';
                ctx.fillRect(px, py, squareSizePx, squareSizePx);

                // Under-layer beads (with same gap style)
                for (let by = 0; by < squareSizeBeads; by++) {
                    for (let bx = 0; bx < squareSizeBeads; bx++) {
                        ctx.fillStyle = UNDER_COLOR_HEX;
                        ctx.fillRect(
                            px + (bx + 0) * cellSize + gapPx,
                            py + (by + 0) * cellSize + gapPx,
                            cellSize - gapPx * 2,
                            cellSize - gapPx * 2
                        );
                    }
                }

                // Shadow for depth (top-left edges)
                ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
                ctx.fillRect(px, py, squareSizePx, Math.max(2, cellSize * 0.5));
                ctx.fillRect(px, py, Math.max(2, cellSize * 0.5), squareSizePx);

                // Border around each removed square
                ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
                ctx.lineWidth = Math.max(1.5, cellSize * 0.4);
                ctx.strokeRect(px, py, squareSizePx, squareSizePx);
            }
        }

        // Outer edge highlight
        ctx.strokeStyle = 'rgba(255, 180, 80, 0.06)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, TEXTURE_SIZE - 2, TEXTURE_SIZE - 2);

        const texture = new THREE.CanvasTexture(canvas);
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        return texture;
    }

    // --- Generate "solid" face texture (no cutouts, all beads) ---
    function generateSolidTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = TEXTURE_SIZE;
        canvas.height = TEXTURE_SIZE;
        const ctx = canvas.getContext('2d');
        const cellSize = TEXTURE_SIZE / GRID_SIZE;

        // Fill gaps between beads (dark background showing through)
        ctx.fillStyle = '#1a0e02';
        ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);

        // Draw each bead as a slightly smaller filled rect (gap shows the dark bg)
        const gapPx = Math.max(1, cellSize * 0.15); // ~15% gap for visible separation
        for (let by = 0; by < GRID_SIZE; by++) {
            for (let bx = 0; bx < GRID_SIZE; bx++) {
                ctx.fillStyle = BEAD_COLOR_HEX;
                ctx.fillRect(
                    bx * cellSize + gapPx,
                    by * cellSize + gapPx,
                    cellSize - gapPx * 2,
                    cellSize - gapPx * 2
                );
            }
        }

        ctx.strokeStyle = 'rgba(255, 180, 80, 0.06)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, TEXTURE_SIZE - 2, TEXTURE_SIZE - 2);

        const texture = new THREE.CanvasTexture(canvas);
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        return texture;
    }

    // --- Create the main cube (starts with solid textures, switches to cutout textures) ---
    const cubeGroup = new THREE.Group();
    scene.add(cubeGroup);

    const geometry = new THREE.BoxGeometry(CUBE_WORLD_SIZE, CUBE_WORLD_SIZE, CUBE_WORLD_SIZE);

    // Start with solid textures (no cutouts visible)
    const solidMaterials = [];
    for (let i = 0; i < 6; i++) {
        solidMaterials.push(new THREE.MeshStandardMaterial({
            map: generateSolidTexture(),
            roughness: 0.55,
            metalness: 0.15,
        }));
    }

    // Pre-generate cutout textures
    const cutoutMaterials = [];
    for (let i = 0; i < 6; i++) {
        cutoutMaterials.push(new THREE.MeshStandardMaterial({
            map: generateFaceTexture(i),
            roughness: 0.55,
            metalness: 0.15,
        }));
    }

    const cube = new THREE.Mesh(geometry, solidMaterials);
    cubeGroup.add(cube);

    cubeGroup.rotation.x = 0.4;
    cubeGroup.rotation.y = 0.6;

    // --- Falling Blocks System ---
    // For each face, create small box meshes representing the removed surface blocks.
    // They start positioned on the cube surface, then "fall" off.

    const halfCube = CUBE_WORLD_SIZE / 2;
    const beadWorldSize = CUBE_WORLD_SIZE / GRID_SIZE; // world size of one bead
    const blockThickness = beadWorldSize * 1.5; // slight thickness for the surface blocks

    const fallingBlocks = []; // { mesh, velocity, angularVel, released, faceIndex }
    const blockMaterial = new THREE.MeshStandardMaterial({
        color: 0xf7931a,
        roughness: 0.55,
        metalness: 0.15,
    });

    // Create blocks for each face
    for (let faceIdx = 0; faceIdx < 6; faceIdx++) {
        const level = HALVING_LEVELS[faceIdx];
        const face = FACE_DEFS[faceIdx];
        const blockBeadSize = level.size; // beads per block side
        const blockWorldSize = blockBeadSize * beadWorldSize;
        const strideBeads = blockBeadSize * 2; // spacing = own width
        const totalSpan = level.gridSide > 1
            ? (level.gridSide - 1) * strideBeads + blockBeadSize
            : blockBeadSize;
        const startBead = (GRID_SIZE - totalSpan) / 2;

        // Block geometry for this face's halving level
        // The block is a thin slab: blockWorldSize × blockWorldSize × blockThickness
        let blockGeo;
        if (face.axis === 'x') {
            blockGeo = new THREE.BoxGeometry(blockThickness, blockWorldSize, blockWorldSize);
        } else if (face.axis === 'y') {
            blockGeo = new THREE.BoxGeometry(blockWorldSize, blockThickness, blockWorldSize);
        } else {
            blockGeo = new THREE.BoxGeometry(blockWorldSize, blockWorldSize, blockThickness);
        }

        for (let gy = 0; gy < level.gridSide; gy++) {
            for (let gx = 0; gx < level.gridSide; gx++) {
                const mesh = new THREE.Mesh(blockGeo, blockMaterial);

                // Position: center of this block on the face surface (spaced by own width)
                const beadU = startBead + gx * strideBeads + blockBeadSize / 2;
                const beadV = startBead + gy * strideBeads + blockBeadSize / 2;

                // Convert bead coords to world coords (-halfCube to +halfCube)
                const worldU = (beadU / GRID_SIZE - 0.5) * CUBE_WORLD_SIZE * face.uFlip;
                const worldV = (beadV / GRID_SIZE - 0.5) * CUBE_WORLD_SIZE * face.vFlip;
                const worldN = face.dir * (halfCube + blockThickness / 2); // slightly above surface

                const pos = new THREE.Vector3();
                pos[face.axis] = worldN;
                pos[face.u] = worldU;
                pos[face.v] = worldV;

                mesh.position.copy(pos);
                cubeGroup.add(mesh);

                fallingBlocks.push({
                    mesh,
                    faceIndex: faceIdx,
                    // World-space velocity and angular velocity (set when released)
                    velocity: new THREE.Vector3(0, 0, 0),
                    angularVel: new THREE.Vector3(
                        (Math.random() - 0.5) * 2,
                        (Math.random() - 0.5) * 2,
                        (Math.random() - 0.5) * 2
                    ),
                    released: false,
                    worldPos: new THREE.Vector3(),
                    active: true,
                });
            }
        }
    }

    // --- Animation State ---
    let animationPhase = 'solid'; // 'solid' → 'breaking' → 'falling' → 'done'
    let animationTimer = 0;
    const SOLID_DURATION = 2.0;       // seconds before blocks start falling
    const STAGGER_DURATION = 1.5;     // seconds to stagger block releases across faces
    const GRAVITY = -6.0;             // world units/s²
    const FADE_Y = -8;               // y-position below which blocks are removed

    // Sort blocks by face index for staggered release (face 0 first = biggest blocks)
    // Already in order since we iterate faces 0-5

    function releaseBlock(block) {
        if (block.released) return;
        block.released = true;

        // Get world position of block
        block.mesh.getWorldPosition(block.worldPos);

        // Remove from cube group, add to scene at same world position
        cubeGroup.remove(block.mesh);
        scene.add(block.mesh);
        block.mesh.position.copy(block.worldPos);

        // Copy world rotation
        const worldQuat = new THREE.Quaternion();
        block.mesh.getWorldQuaternion(worldQuat);
        block.mesh.quaternion.copy(worldQuat);

        // Initial velocity: slight outward push + small random
        const outward = block.worldPos.clone().normalize();
        block.velocity.set(
            outward.x * 0.3 + (Math.random() - 0.5) * 0.2,
            -0.5 + Math.random() * 0.3, // slight downward
            outward.z * 0.3 + (Math.random() - 0.5) * 0.2
        );
    }

    // --- Mouse / Touch Drag Rotation ---
    let isDragging = false;
    let previousMouse = { x: 0, y: 0 };
    let rotationVelocity = { x: 0, y: 0 };
    let autoRotate = true;
    const AUTO_ROTATE_SPEED = 0.003;
    const DRAG_SENSITIVITY = 0.005;
    const DAMPING = 0.95;
    let autoRotateTimer = null;

    function onPointerDown(e) {
        if (e.target.closest('#info-panel') || e.target.closest('#info-toggle')) return;
        isDragging = true;
        autoRotate = false;
        clearTimeout(autoRotateTimer);
        const point = e.touches ? e.touches[0] : e;
        previousMouse.x = point.clientX;
        previousMouse.y = point.clientY;
    }

    function onPointerMove(e) {
        if (!isDragging) return;
        const point = e.touches ? e.touches[0] : e;
        rotationVelocity.x = (point.clientY - previousMouse.y) * DRAG_SENSITIVITY;
        rotationVelocity.y = (point.clientX - previousMouse.x) * DRAG_SENSITIVITY;
        previousMouse.x = point.clientX;
        previousMouse.y = point.clientY;
    }

    function onPointerUp() {
        isDragging = false;
        autoRotateTimer = setTimeout(() => { autoRotate = true; }, 3000);
    }

    renderer.domElement.addEventListener('mousedown', onPointerDown);
    renderer.domElement.addEventListener('mousemove', onPointerMove);
    renderer.domElement.addEventListener('mouseup', onPointerUp);
    renderer.domElement.addEventListener('mouseleave', onPointerUp);
    renderer.domElement.addEventListener('touchstart', onPointerDown, { passive: true });
    renderer.domElement.addEventListener('touchmove', onPointerMove, { passive: true });
    renderer.domElement.addEventListener('touchend', onPointerUp);

    // --- Scroll to zoom ---
    renderer.domElement.addEventListener('wheel', (e) => {
        e.preventDefault();
        camera.position.z = Math.max(2.5, Math.min(10, camera.position.z + e.deltaY * 0.005));
    }, { passive: false });

    // --- Info Panel Toggle ---
    const infoToggle = document.getElementById('info-toggle');
    const infoPanel = document.getElementById('info-panel');
    const infoClose = document.getElementById('info-close');

    infoToggle.addEventListener('click', () => { infoPanel.classList.toggle('hidden'); });
    infoClose.addEventListener('click', () => { infoPanel.classList.add('hidden'); });

    // --- Clock ---
    let lastTime = performance.now();

    // --- Animation Loop ---
    function animate() {
        requestAnimationFrame(animate);

        const now = performance.now();
        const dt = Math.min((now - lastTime) / 1000, 0.05); // cap dt
        lastTime = now;

        // Rotation: when not dragging, velocity decays toward gentle auto-rotate
        if (!isDragging) {
            const targetVelX = AUTO_ROTATE_SPEED * 0.3;
            const targetVelY = AUTO_ROTATE_SPEED;
            rotationVelocity.x = rotationVelocity.x * DAMPING + targetVelX * (1 - DAMPING);
            rotationVelocity.y = rotationVelocity.y * DAMPING + targetVelY * (1 - DAMPING);
        }
        cubeGroup.rotation.x += rotationVelocity.x;
        cubeGroup.rotation.y += rotationVelocity.y;

        // Animation phases
        animationTimer += dt;

        if (animationPhase === 'solid' && animationTimer >= SOLID_DURATION) {
            animationPhase = 'breaking';
            animationTimer = 0;

            // Switch cube to cutout textures (reveal under-layer)
            cube.material = cutoutMaterials;
        }

        if (animationPhase === 'breaking') {
            // Stagger release: face 0 (1 block) first, face 5 (1024 blocks) last
            const progress = Math.min(animationTimer / STAGGER_DURATION, 1.0);

            for (const block of fallingBlocks) {
                if (block.released) continue;
                // Release threshold based on face index
                const threshold = block.faceIndex / 6;
                if (progress >= threshold) {
                    releaseBlock(block);
                }
            }

            // Check if all released
            if (progress >= 1.0) {
                animationPhase = 'falling';
            }
        }

        // Update falling blocks physics
        let anyActive = false;
        for (const block of fallingBlocks) {
            if (!block.released || !block.active) continue;

            // Gravity
            block.velocity.y += GRAVITY * dt;

            // Move
            block.mesh.position.x += block.velocity.x * dt;
            block.mesh.position.y += block.velocity.y * dt;
            block.mesh.position.z += block.velocity.z * dt;

            // Spin
            block.mesh.rotation.x += block.angularVel.x * dt;
            block.mesh.rotation.y += block.angularVel.y * dt;
            block.mesh.rotation.z += block.angularVel.z * dt;

            // Remove when far below
            if (block.mesh.position.y < FADE_Y) {
                scene.remove(block.mesh);
                block.active = false;
            } else {
                anyActive = true;
            }
        }

        if (animationPhase === 'falling' && !anyActive) {
            animationPhase = 'done';
        }

        renderer.render(scene, camera);
    }

    animate();

    // --- Resize ---
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

})();
