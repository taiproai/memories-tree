import React, { useRef, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { EffectComposer, Bloom, Vignette, Noise } from '@react-three/postprocessing';
import { AppState, HandData, ParticleData, GestureType } from '../types';

// Constants for animation
const LERP_SPEED = 0.05;
const ROTATION_SPEED = 0.5;
// Festive Light Palette
const LIGHT_COLORS = ['#ff0000', '#00ff00', '#0088ff', '#ffff00', '#ff00ff', '#ff8800', '#ffffff'];

interface TreeSceneProps {
  appState: AppState;
  handData: HandData;
  photos: string[];
  setAppState: (state: AppState) => void;
}

// Reusable Geometry to save draw calls
const boxGeo = new THREE.BoxGeometry(0.15, 0.15, 0.15);
const sphereGeo = new THREE.SphereGeometry(0.08, 16, 16);
const lightGeo = new THREE.SphereGeometry(0.05, 8, 8); 
const leafGeo = new THREE.TetrahedronGeometry(0.12, 0); 
const planeGeo = new THREE.PlaneGeometry(1, 1); 

export const TreeScene: React.FC<TreeSceneProps> = ({ appState, handData, photos, setAppState }) => {
  const groupRef = useRef<THREE.Group>(null);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const { camera, viewport } = useThree();

  // Generate Particle Data
  const particles = useMemo(() => {
    const data: ParticleData[] = [];
    const count = 1300; // Slightly more particles for richness
    const treeHeight = 10;
    const maxRadius = 4;

    // Helper for tree shape (Cone volume)
    const getTreePos = (i: number, total: number) => {
      const pct = i / total; 
      const y = pct * treeHeight - (treeHeight / 2); 
      const baseRadius = ((treeHeight / 2 - y) / treeHeight) * maxRadius;
      const radius = baseRadius * Math.sqrt(Math.random()); 
      
      const angle = i * 2.39996; 
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      return new THREE.Vector3(x, y, z);
    };

    // Helper for scattered shape
    const getScatteredPos = () => {
      const range = 12;
      return new THREE.Vector3(
        (Math.random() - 0.5) * range,
        (Math.random() - 0.5) * range,
        (Math.random() - 0.5) * range
      );
    };

    let photoIndex = 0;

    for (let i = 0; i < count; i++) {
      const posTree = getTreePos(i, count);
      const posScattered = getScatteredPos();
      
      let type: ParticleData['type'] = 'LEAF';
      let scale = Math.random() * 0.5 + 0.5;
      let rot = new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      let color: string | undefined = undefined;

      // Distribute types
      const rand = Math.random();
      
      // 1. Photos
      if (photoIndex < photos.length && rand > 0.96) {
        type = 'PHOTO';
        scale = 1.2;
        const radiusAtHeight = ((treeHeight / 2 - posTree.y) / treeHeight) * maxRadius;
        const currentAngle = Math.atan2(posTree.z, posTree.x);
        posTree.set(
          Math.cos(currentAngle) * (radiusAtHeight + 0.5),
          posTree.y,
          Math.sin(currentAngle) * (radiusAtHeight + 0.5)
        );
        rot = new THREE.Euler(0, currentAngle + Math.PI / 2, 0); 
        photoIndex++;
      }
      // 2. Lights (18%) - Multi-colored
      else if (rand < 0.18) {
        type = 'LIGHT';
        scale = Math.random() * 0.4 + 0.4;
        posTree.multiplyScalar(1.05); // Push out
        color = LIGHT_COLORS[Math.floor(Math.random() * LIGHT_COLORS.length)];
      }
      // 3. Ornaments (20%) - Mixed Colors
      else if (rand < 0.38) {
        const ornamentRand = Math.random();
        if (ornamentRand < 0.3) type = 'ORNAMENT_RED';
        else if (ornamentRand < 0.6) type = 'ORNAMENT_GOLD';
        else if (ornamentRand < 0.8) type = 'ORNAMENT_BLUE';
        else type = 'ORNAMENT_SILVER';
        
        scale = Math.random() * 0.5 + 0.5;
        posTree.multiplyScalar(1.02);
      }
      // 4. Leaves (Remaining)
      else {
        type = 'LEAF';
      }

      data.push({
        id: `p-${i}`,
        type,
        positionTree: posTree,
        positionScattered: posScattered,
        rotation: rot,
        scale,
        textureUrl: type === 'PHOTO' ? photos[photoIndex - 1] : undefined,
        color
      });
    }

    return data;
  }, [photos]);

  // Frame Loop: Animation Logic
  useFrame((state, delta) => {
    if (!groupRef.current) return;

    if (handData.isPresent && appState !== AppState.FOCUSED) {
      const targetRotY = (handData.x - 0.5) * 2 * ROTATION_SPEED;
      groupRef.current.rotation.y += targetRotY * delta;
    } else if (appState === AppState.TREE) {
      groupRef.current.rotation.y += 0.15 * delta;
    }

    if (handData.gesture === GestureType.OPEN_PALM && appState === AppState.TREE) {
      setAppState(AppState.SCATTERED);
    }
    if (handData.gesture === GestureType.FIST && (appState === AppState.SCATTERED || appState === AppState.FOCUSED)) {
        setAppState(AppState.TREE);
        setFocusedIndex(null);
    }

    if (appState === AppState.SCATTERED && handData.gesture === GestureType.PINCH && !focusedIndex) {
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
      <ambientLight intensity={0.1} color="#001100" />
      <spotLight position={[10, 10, 10]} angle={0.5} penumbra={1} intensity={2} color="#ffffff" castShadow />
      <pointLight position={[-10, -5, -10]} intensity={1} color="#5555ff" />
      <Environment preset="night" />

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

      <EffectComposer enableNormalPass={false}>
        <Bloom luminanceThreshold={0.2} mipmapBlur intensity={2.0} radius={0.6} />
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
  const targetScaleVec = useMemo(() => new THREE.Vector3(), []); 
  const texture = useTexture(data.type === 'PHOTO' ? (data.textureUrl || '') : 'https://picsum.photos/200/200');
  
  // Random phase for blinking lights
  const randomPhase = useMemo(() => Math.random() * 100, []);

  useFrame((state, delta) => {
    if (!meshRef.current) return;

    if (isFocused) {
      targetPos.current.set(0, 0, 4); 
      meshRef.current.lookAt(state.camera.position);
    } else if (appState === AppState.TREE) {
      targetPos.current.copy(data.positionTree);
    } else {
      targetPos.current.copy(data.positionScattered);
      targetPos.current.y += Math.sin(state.clock.elapsedTime + data.positionScattered.x) * 0.002;
    }

    meshRef.current.position.lerp(targetPos.current, LERP_SPEED * (isFocused ? 2 : 1));

    let targetScale = data.scale;
    if (isFocused) targetScale = 3; 
    else if (data.type === 'PHOTO') targetScale = 0.8;

    // Enhanced Twinkle Logic for Lights
    if (data.type === 'LIGHT' && !isFocused) {
        // Create a sharp blink effect
        const t = state.clock.elapsedTime * 2 + randomPhase;
        const blink = Math.sin(t) > 0.8 ? 1.5 : 0.8; // Burst brightness
        targetScale *= blink;
        
        // Dynamic material emissive update to make it pulse
        if (meshRef.current.material instanceof THREE.MeshStandardMaterial) {
           meshRef.current.material.emissiveIntensity = blink * 3;
        }
    }

    targetScaleVec.setScalar(targetScale);
    meshRef.current.scale.lerp(targetScaleVec, LERP_SPEED);

    if (!isFocused) {
        meshRef.current.rotation.x += 0.01 * (data.id.charCodeAt(0) % 2 ? 1 : -1);
        meshRef.current.rotation.y += 0.01;
    }
  });

  // Materials
  const materials = useMemo(() => {
    return {
      gold: new THREE.MeshStandardMaterial({ 
        color: "#FFD700", roughness: 0.1, metalness: 0.9, emissive: "#553300", emissiveIntensity: 0.2
      }),
      red: new THREE.MeshStandardMaterial({ 
        color: "#AA0000", roughness: 0.15, metalness: 0.7, emissive: "#220000", emissiveIntensity: 0.2
      }),
      blue: new THREE.MeshStandardMaterial({ 
        color: "#0033AA", roughness: 0.15, metalness: 0.8, emissive: "#000044", emissiveIntensity: 0.2
      }),
      silver: new THREE.MeshStandardMaterial({ 
        color: "#E0E0E0", roughness: 0.2, metalness: 1.0, emissive: "#222222", emissiveIntensity: 0.1
      }),
      leaf: new THREE.MeshStandardMaterial({
        color: "#0a3a12", roughness: 0.8, metalness: 0.1
      }),
    };
  }, []);

  if (data.type === 'PHOTO') {
    return (
      <mesh ref={meshRef} geometry={planeGeo}>
        <meshBasicMaterial map={texture} side={THREE.DoubleSide} toneMapped={false} />
        <mesh scale={[1.05, 1.05, 1]} position={[0,0,-0.01]}>
             <planeGeometry args={[1,1]} />
             {/* Rainbow rim effect for photos */}
             <meshBasicMaterial color="#ffffff" transparent opacity={0.3} />
        </mesh>
      </mesh>
    );
  }

  // Handle Dynamic Light Material
  if (data.type === 'LIGHT') {
      return (
          <mesh 
            ref={meshRef} 
            geometry={lightGeo} 
            rotation={data.rotation}
          >
              <meshStandardMaterial 
                  color={data.color || '#ffffff'} 
                  emissive={data.color || '#ffffff'}
                  emissiveIntensity={2}
                  toneMapped={false}
              />
          </mesh>
      );
  }

  let geometry;
  let material;

  switch (data.type) {
    case 'ORNAMENT_GOLD':
      geometry = boxGeo;
      material = materials.gold;
      break;
    case 'ORNAMENT_RED':
      geometry = sphereGeo;
      material = materials.red;
      break;
    case 'ORNAMENT_BLUE':
      geometry = sphereGeo;
      material = materials.blue;
      break;
    case 'ORNAMENT_SILVER':
      geometry = boxGeo; // Use box for silver to add variety in shape too
      material = materials.silver;
      break;
    case 'LEAF':
    default:
      geometry = leafGeo;
      material = materials.leaf;
      break;
  }

  return (
    <mesh 
      ref={meshRef} 
      geometry={geometry} 
      material={material} 
      rotation={data.rotation}
    />
  );
};