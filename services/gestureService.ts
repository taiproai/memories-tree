import { FilesetResolver, HandLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";
import { GestureType } from "../types";

export class GestureRecognizer {
  private handLandmarker: HandLandmarker | null = null;
  private runningMode: "IMAGE" | "VIDEO" = "VIDEO";

  async initialize() {
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm"
    );
    
    this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
        delegate: "GPU"
      },
      runningMode: this.runningMode,
      numHands: 1
    });
  }

  detect(video: HTMLVideoElement): { gesture: GestureType; x: number; y: number } {
    if (!this.handLandmarker) return { gesture: GestureType.NONE, x: 0.5, y: 0.5 };

    const startTimeMs = performance.now();
    const result = this.handLandmarker.detectForVideo(video, startTimeMs);

    if (result.landmarks && result.landmarks.length > 0) {
      const landmarks = result.landmarks[0];
      const gesture = this.classifyGesture(landmarks);
      
      // Use index finger tip for cursor position
      const indexTip = landmarks[8];
      
      // Mirror X because webcam is mirrored
      return { 
        gesture, 
        x: 1 - indexTip.x, 
        y: indexTip.y 
      };
    }

    return { gesture: GestureType.NONE, x: 0.5, y: 0.5 };
  }

  private classifyGesture(landmarks: NormalizedLandmark[]): GestureType {
    // Fingers: Thumb=0, Index=1, Middle=2, Ring=3, Pinky=4
    // Tips: 4, 8, 12, 16, 20
    // PIP joints (knuckles): 2, 6, 10, 14, 18
    
    const isFingerExtended = (tipIdx: number, pipIdx: number) => {
      return landmarks[tipIdx].y < landmarks[pipIdx].y; // Y increases downwards
    };

    // Check extension for Index, Middle, Ring, Pinky
    const indexExt = isFingerExtended(8, 6);
    const middleExt = isFingerExtended(12, 10);
    const ringExt = isFingerExtended(16, 14);
    const pinkyExt = isFingerExtended(20, 18);

    // Count extended fingers (excluding thumb)
    const extendedCount = [indexExt, middleExt, ringExt, pinkyExt].filter(Boolean).length;

    // PINCH LOGIC: Distance between Thumb tip (4) and Index tip (8)
    const pinchDistance = Math.hypot(
      landmarks[4].x - landmarks[8].x,
      landmarks[4].y - landmarks[8].y
    );

    // FIST: 0 or 1 fingers extended (sometimes thumb sticks out)
    if (extendedCount <= 1 && pinchDistance > 0.1) {
      return GestureType.FIST;
    }

    // OPEN PALM: All 4 non-thumb fingers extended
    if (extendedCount === 4) {
      return GestureType.OPEN_PALM;
    }

    // PINCH: Index extended or close to thumb, others might be curled or extended
    if (pinchDistance < 0.05) {
      return GestureType.PINCH;
    }

    return GestureType.NONE;
  }
}