import React, { useRef, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { EffectComposer, Bloom, Vignette, Noise } from '@react-three/postprocessing';
import { AppState, HandData, ParticleData, GestureType } from '../types';

// Constants for animation
const LERP_SPEED = 0.05;
const ROTATION_SPEED = 0.5;

interface TreeSceneProps {
  appState: AppState;
  handData: HandData;
  photos: string[];
  setAppState: (state: AppState) => void;
}

// Reusable Geometry to save draw calls
const boxGeo = new THREE.BoxGeometry(0.15, 0.15, 0.15);
const sphereGeo = new THREE.SphereGeometry(0.08, 16, 16);
const planeGeo = new THREE.PlaneGeometry(1, 1); // For photos

export const TreeScene: React.FC<TreeSceneProps> = ({ appState, handData, photos, setAppState }) => {
  const groupRef = useRef<THREE.Group>(null);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const { camera, viewport } = useThree();

  // Generate Particle Data
  const particles = useMemo(() => {
    const data: ParticleData[] = [];
    const count = 300; // Total particles
    const treeHeight = 8;
    const maxRadius = 3.5;

    // Helper for tree shape
    const getTreePos = (i: number, total: number) => {
      const y = (i / total) * treeHeight - (treeHeight / 2); // Bottom to top
      const radius = ((treeHeight / 2 - y) / treeHeight) * maxRadius;
      const angle = i * 0.5; // Spiral
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      return new THREE.Vector3(x, y, z);
    };

    // Helper for scattered shape
    const getScatteredPos = () => {
      const range = 10;
      return new THREE.Vector3(
        (Math.random() - 0.5) * range,
        (Math.random() - 0.5) * range,
        (Math.random() - 0.5) * range
      );
    };

    // 1. Photos
    photos.forEach((url, i) => {
      data.push({
        id: `photo-${i}`,
        type: 'PHOTO',
        positionTree: getTreePos(i * (count / photos.length), count).addScalar(0.2), // Push out slightly
        positionScattered: getScatteredPos(),
        rotation: new THREE.Euler(0, Math.random() * Math.PI, 0),
        scale: 1,
        textureUrl: url
      });
    });

    // 2. Ornaments
    for (let i = 0; i < count; i++) {
      const isRed = Math.random() > 0.5;
      data.push({
        id: `ornament-${i}`,
        type: isRed ? 'ORNAMENT_RED' : 'ORNAMENT_GOLD',
        positionTree: getTreePos(i, count),
        positionScattered: getScatteredPos(),
        rotation: new THREE.Euler(Math.random(), Math.random(), Math.random()),
        scale: Math.random() * 0.5 + 0.5,
      });
    }

    return data;
  }, [photos]);

  // Frame Loop: Animation Logic
  useFrame((state, delta) => {
    if (!groupRef.current) return;

    // 1. Group Rotation based on Hand X (if present) or Auto-spin
    if (handData.isPresent && appState !== AppState.FOCUSED) {
      // Map hand X (0-1) to rotation speed
      const targetRotY = (handData.x - 0.5) * 2 * ROTATION_SPEED;
      groupRef.current.rotation.y += targetRotY * delta;
    } else if (appState === AppState.TREE) {
      groupRef.current.rotation.y += 0.1 * delta;
    }

    // 2. Gesture State Switching Logic
    // Only switch if we have a clear gesture and aren't locked in focus
    if (handData.gesture === GestureType.OPEN_PALM && appState === AppState.TREE) {
      setAppState(AppState.SCATTERED);
    }
    if (handData.gesture === GestureType.FIST && (appState === AppState.SCATTERED || appState === AppState.FOCUSED)) {
        setAppState(AppState.TREE);
        setFocusedIndex(null);
    }

    // 3. Pinch to Focus Logic
    // If scattered, pinch, and we are "hovering" (conceptually) near a photo? 
    // Simplified: If scattered and pinch, focus the photo closest to center or random if none focused
    if (appState === AppState.SCATTERED && handData.gesture === GestureType.PINCH && !focusedIndex) {
        // Find a random photo to focus on for demo purposes, 
        // real implementation would raycast from hand position
        const photoIndices = particles.map((p, i) => p.type === 'PHOTO' ? i : -1).filter(i => i !== -1);
        if (photoIndices.length > 0) {
            const randomPhoto = photoIndices[Math.floor(Math.random() * photoIndices.length)];
            setFocusedIndex(randomPhoto);
            setAppState(AppState.FOCUSED);
        }
    }
  });

  return (
    <>
      {/* Lighting & Environment */}
      <ambientLight intensity={0.2} color="#001100" />
      <spotLight position={[10, 10, 10]} angle={0.5} penumbra={1} intensity={2} color="#ffd700" castShadow />
      <pointLight position={[-10, -5, -10]} intensity={1} color="#ff0000" />
      <Environment preset="city" />

      {/* Main Group */}
      <group ref={groupRef}>
        {particles.map((data, i) => (
          <Particle 
            key={data.id} 
            data={data} 
            appState={appState} 
            isFocused={i === focusedIndex}
            handData={handData}
          />
        ))}
      </group>

      {/* Post Processing */}
      <EffectComposer enableNormalPass={false}>
        <Bloom luminanceThreshold={0.2} mipmapBlur intensity={1.5} radius={0.6} />
        <Noise opacity={0.02} />
        <Vignette eskil={false} offset={0.1} darkness={1.1} />
      </EffectComposer>
    </>
  );
};

// Individual Particle Component
const Particle: React.FC<{ 
  data: ParticleData; 
  appState: AppState; 
  isFocused: boolean;
  handData: HandData;
}> = ({ data, appState, isFocused, handData }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const targetPos = useRef(new THREE.Vector3());
  // Use useMemo to avoid recreating the vector every frame/render
  const targetScaleVec = useMemo(() => new THREE.Vector3(), []); 
  const texture = useTexture(data.type === 'PHOTO' ? (data.textureUrl || '') : 'https://picsum.photos/200/200');

  useFrame((state, delta) => {
    if (!meshRef.current) return;

    // Determine Target Position based on State
    if (isFocused) {
      // Bring to front center
      // Invert group rotation roughly to face camera
      targetPos.current.set(0, 0, 4); 
      meshRef.current.lookAt(state.camera.position);
    } else if (appState === AppState.TREE) {
      targetPos.current.copy(data.positionTree);
    } else {
      // SCATTERED
      targetPos.current.copy(data.positionScattered);
      
      // Subtle float effect
      targetPos.current.y += Math.sin(state.clock.elapsedTime + data.positionScattered.x) * 0.002;
    }

    // Lerp Position
    meshRef.current.position.lerp(targetPos.current, LERP_SPEED * (isFocused ? 2 : 1));

    // Scale Logic
    let targetScale = data.scale;
    if (isFocused) targetScale = 3; // Zoom in
    else if (data.type === 'PHOTO') targetScale = 0.8;

    // Use vector lerp to avoid lerpScalar error
    targetScaleVec.setScalar(targetScale);
    meshRef.current.scale.lerp(targetScaleVec, LERP_SPEED);

    // Rotation
    if (!isFocused) {
        meshRef.current.rotation.x += 0.01 * (data.id.charCodeAt(0) % 2 ? 1 : -1);
        meshRef.current.rotation.y += 0.01;
    }
  });

  // Materials
  const goldMaterial = useMemo(() => new THREE.MeshStandardMaterial({ 
    color: "#FFD700", roughness: 0.1, metalness: 0.8, emissive: "#553300" 
  }), []);
  
  const redMaterial = useMemo(() => new THREE.MeshStandardMaterial({ 
    color: "#8B0000", roughness: 0.2, metalness: 0.6, emissive: "#220000" 
  }), []);

  if (data.type === 'PHOTO') {
    return (
      <mesh ref={meshRef} geometry={planeGeo}>
        <meshBasicMaterial map={texture} side={THREE.DoubleSide} toneMapped={false} />
        {/* Glow border */}
        <mesh scale={[1.05, 1.05, 1]} position={[0,0,-0.01]}>
             <planeGeometry args={[1,1]} />
             <meshBasicMaterial color="#ffffaa" transparent opacity={0.5} />
        </mesh>
      </mesh>
    );
  }

  return (
    <mesh 
      ref={meshRef} 
      geometry={data.type.includes('GOLD') ? boxGeo : sphereGeo} 
      material={data.type.includes('GOLD') ? goldMaterial : redMaterial} 
    />
  );
};