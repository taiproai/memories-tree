import * as THREE from 'three';

export enum AppState {
  IDLE = 'IDLE',
  TREE = 'TREE',
  SCATTERED = 'SCATTERED',
  FOCUSED = 'FOCUSED'
}

export enum GestureType {
  NONE = 'NONE',
  OPEN_PALM = 'OPEN_PALM',
  FIST = 'FIST',
  PINCH = 'PINCH'
}

export interface ParticleData {
  id: string;
  type: 'PHOTO' | 'ORNAMENT_GOLD' | 'ORNAMENT_RED' | 'ORNAMENT_SILVER' | 'ORNAMENT_BLUE' | 'LIGHT' | 'LEAF';
  positionTree: THREE.Vector3;
  positionScattered: THREE.Vector3;
  rotation: THREE.Euler;
  scale: number;
  textureUrl?: string; // Only for photos
  color?: string; // Specific color for lights
}

export interface HandData {
  gesture: GestureType;
  x: number; // Normalized 0-1
  y: number; // Normalized 0-1
  isPresent: boolean;
}