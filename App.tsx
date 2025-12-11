import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { GestureRecognizer } from './services/gestureService';
import { TreeScene } from './components/TreeScene';
import { AppState, GestureType, HandData } from './types';
import { Loader } from '@react-three/drei';

// Default Placeholders if user doesn't upload
const DEFAULT_PHOTOS = [
  'https://picsum.photos/id/10/400/400',
  'https://picsum.photos/id/15/400/400',
  'https://picsum.photos/id/20/400/400',
  'https://picsum.photos/id/25/400/400',
  'https://picsum.photos/id/30/400/400',
];

const App: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const recognizerRef = useRef<GestureRecognizer | null>(null);
  const requestRef = useRef<number | null>(null);
  
  const [loading, setLoading] = useState(true);
  const [photos, setPhotos] = useState<string[]>(DEFAULT_PHOTOS);
  const [appState, setAppState] = useState<AppState>(AppState.TREE);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [handData, setHandData] = useState<HandData>({
    gesture: GestureType.NONE,
    x: 0.5,
    y: 0.5,
    isPresent: false
  });

  // Photo Upload Handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newPhotos = Array.from(e.target.files).map((file: File) => URL.createObjectURL(file));
      setPhotos(prev => [...newPhotos, ...prev].slice(0, 15)); // Keep max 15
    }
  };

  // Initialize MediaPipe
  useEffect(() => {
    const init = async () => {
      const recognizer = new GestureRecognizer();
      await recognizer.initialize();
      recognizerRef.current = recognizer;
      setLoading(false);
    };
    init();
  }, []);

  // Start Camera
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        setPermissionGranted(true);
        startDetectionLoop();
      }
    } catch (err) {
      console.error("Camera denied:", err);
      alert("Camera access is required for gesture control.");
    }
  };

  // Detection Loop
  const startDetectionLoop = () => {
    const loop = () => {
      if (videoRef.current && recognizerRef.current && videoRef.current.readyState === 4) {
        const result = recognizerRef.current.detect(videoRef.current);
        // Smooth data updates could happen here, but direct set is okay for React 18 batching
        setHandData(prev => ({
            ...result,
            isPresent: result.gesture !== GestureType.NONE || prev.isPresent // Sticky presence
        }));
      }
      requestRef.current = requestAnimationFrame(loop);
    };
    loop();
  };

  useEffect(() => {
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, []);

  return (
    <div className="w-full h-screen bg-[#050505] text-white relative overflow-hidden">
      
      {/* 3D Canvas */}
      <div className="absolute inset-0 z-0">
        <Canvas camera={{ position: [0, 0, 10], fov: 45 }} shadows dpr={[1, 2]}>
          <color attach="background" args={['#020b05']} />
          <TreeScene 
            appState={appState} 
            handData={handData} 
            photos={photos} 
            setAppState={setAppState} 
          />
        </Canvas>
        <Loader />
      </div>

      {/* Hidden Video for CV */}
      <video 
        ref={videoRef} 
        className="absolute bottom-4 right-4 w-32 h-24 object-cover opacity-50 z-50 rounded-lg border border-gold-500 transform scale-x-[-1]" 
        muted 
        playsInline 
      />

      {/* UI Overlay */}
      <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-6">
        
        {/* Header */}
        <header className="flex justify-between items-start">
          <div>
            <h1 className="text-4xl md:text-6xl font-serif text-[#FFD700] drop-shadow-[0_0_10px_rgba(255,215,0,0.5)]">
              Memories Tree
            </h1>
            <p className="text-emerald-300 font-light tracking-widest mt-2 uppercase text-sm">
              Gesture Controlled Experience
            </p>
          </div>

          <div className="pointer-events-auto bg-black/40 backdrop-blur-md p-4 rounded-xl border border-[#FFD700]/30 hover:border-[#FFD700] transition-colors">
             <label className="cursor-pointer flex flex-col items-center gap-2">
                <span className="text-xs uppercase tracking-widest text-[#FFD700]">Upload Memories</span>
                <input type="file" multiple accept="image/*" onChange={handleFileUpload} className="hidden" />
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
             </label>
          </div>
        </header>

        {/* Start / Instructions */}
        {!permissionGranted ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50 backdrop-blur-sm">
            <div className="text-center p-8 border border-[#FFD700] rounded-2xl bg-black/90 max-w-md pointer-events-auto shadow-[0_0_50px_rgba(255,215,0,0.2)]">
              <h2 className="text-2xl text-[#FFD700] mb-4 font-serif">Enable Camera Access</h2>
              <p className="text-gray-300 mb-6 font-light">
                Use your hands to control the Christmas tree. Upload your photos to create a cloud of memories.
              </p>
              <button 
                onClick={startCamera} 
                disabled={loading}
                className="px-8 py-3 bg-gradient-to-r from-emerald-800 to-emerald-600 text-white rounded-full uppercase tracking-widest hover:scale-105 transition-transform disabled:opacity-50 border border-emerald-400"
              >
                {loading ? "Loading Model..." : "Start Experience"}
              </button>
            </div>
          </div>
        ) : (
          /* Controls Guide */
          <div className="flex flex-col gap-4 max-w-xs pointer-events-auto">
             <InstructionCard icon="🖐️" label="Open Palm" desc="Scatter the memories" active={handData.gesture === GestureType.OPEN_PALM} />
             <InstructionCard icon="✊" label="Fist" desc="Converge to Tree" active={handData.gesture === GestureType.FIST} />
             <InstructionCard icon="👌" label="Pinch" desc="Zoom (in Scatter mode)" active={handData.gesture === GestureType.PINCH} />
             
             <div className="mt-4 p-3 bg-black/50 backdrop-blur-md rounded-lg border border-white/10">
                <div className="text-xs text-emerald-400 uppercase tracking-widest mb-1">Status</div>
                <div className="flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full ${handData.gesture !== GestureType.NONE ? 'bg-green-500 shadow-[0_0_8px_#0f0]' : 'bg-red-500'}`} />
                    <span className="text-sm font-mono text-gray-300">
                        {handData.gesture !== GestureType.NONE ? handData.gesture : "No Hand Detected"}
                    </span>
                </div>
             </div>
          </div>
        )}

      </div>
    </div>
  );
};

const InstructionCard: React.FC<{icon: string, label: string, desc: string, active: boolean}> = ({icon, label, desc, active}) => (
  <div className={`flex items-center gap-4 p-3 rounded-xl border transition-all duration-300 ${active ? 'bg-[#FFD700]/20 border-[#FFD700] scale-105' : 'bg-black/30 border-white/10'}`}>
    <span className="text-2xl">{icon}</span>
    <div>
      <div className={`text-sm font-bold uppercase tracking-wide ${active ? 'text-[#FFD700]' : 'text-gray-200'}`}>{label}</div>
      <div className="text-xs text-gray-400">{desc}</div>
    </div>
  </div>
);

export default App;