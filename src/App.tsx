import React, { useState, useEffect } from 'react';
import { EngineConfig, useAudioTachometer } from './useAudioTachometer';
import { Settings2, ZapOff, Activity, AlertCircle } from 'lucide-react';

const DEFAULT_CONFIG: EngineConfig = {
  cycle: 4,
  cylinders: 1,
  minRpm: 600,
  maxRpm: 4000,
  lowPassFilter: true,
  sensitivity: 0.3, // 0.1 to 0.9
};

function loadConfig(): EngineConfig {
  try {
    const saved = localStorage.getItem('acoustic-tach-config');
    if (saved) return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
  } catch (e) {
    // disregard
  }
  return DEFAULT_CONFIG;
}

function saveConfig(config: EngineConfig) {
  localStorage.setItem('acoustic-tach-config', JSON.stringify(config));
}

export default function App() {
  const [config, setConfig] = useState<EngineConfig>(loadConfig());
  const [showSettings, setShowSettings] = useState(false);

  // Hook handles connection, states and processing
  const { state, rpm, confidence, errorMsg, start, stop } = useAudioTachometer(config);

  useEffect(() => {
    saveConfig(config);
  }, [config]);

  const updateConfig = (updates: Partial<EngineConfig>) => {
    setConfig((prev) => ({ ...prev, ...updates }));
  };

  const isRunning = state === 'running' || state === 'requesting';

  // Format RPM for 5 characters exactly (e.g. " 1500" or "12500")
  const displayRpm = rpm !== null ? rpm.toString().padStart(5, '0') : '-----';

  return (
    <div className="min-h-screen bg-[#050505] text-zinc-400 flex flex-col font-mono selection:bg-amber-900">
      {/* Header */}
      <header className="flex items-center justify-between p-4 border-b border-zinc-800 bg-[#0a0a0a]">
        <div>
          <h1 className="text-xl tracking-widest font-bold text-zinc-100 flex items-center gap-2">
            <Activity className="w-5 h-5 text-amber-500" />
            TACHYMÈTRE<span className="text-amber-500">ACOUSTIQUE</span>
          </h1>
          <p className="text-[10px] uppercase text-zinc-500 mt-1 tracking-widest">Diagnostic Moteur // Série Z-80</p>
        </div>
        <button
          onClick={() => setShowSettings(!showSettings)}
          className={`p-2 border rounded-md transition-colors ${
            showSettings ? 'border-amber-500 text-amber-500 bg-amber-950/30' : 'border-zinc-800 text-zinc-400 hover:text-zinc-100 hover:border-zinc-600'
          }`}
        >
          <Settings2 className="w-5 h-5" />
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col items-center justify-center p-4">
        
        {/* Error messaging */}
        {errorMsg && (
          <div className="mb-8 p-4 bg-red-950/40 border border-red-900 text-red-500 rounded-md flex items-center gap-3 w-full max-w-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span className="text-sm">{errorMsg}</span>
          </div>
        )}

        {/* RPM Display */}
        <div className="w-full max-w-sm flex flex-col items-center">
          <div className="text-zinc-600 text-sm tracking-[0.3em] uppercase mb-4 font-bold">Régime Moteur</div>
          
          <div className="relative w-full aspect-[21/9] bg-zinc-950 border-2 border-zinc-900 rounded-lg shadow-inner flex flex-col items-center justify-center p-4 overflow-hidden relative">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-amber-900/10 via-zinc-950 to-zinc-950 pointer-events-none"></div>
            
            {/* Display Base */}
            <div className="relative font-display text-8xl md:text-9xl leading-none -mt-4 tracking-tight flex items-baseline">
              <div aria-hidden="true" className="absolute select-none bg-led-off">88888</div>
              <div className={`relative ${rpm !== null ? 'text-amber-500' : 'text-zinc-700/50'} digital-glow`}>
                {displayRpm.split('').map((char, i) => (
                   <span key={i} className={char === '0' && rpm !== null && i < (5 - rpm.toString().length) ? 'opacity-20' : ''}>{char}</span>
                ))}
              </div>
              <div className="text-lg text-amber-600 font-mono self-end mb-4 ml-2 tracking-widest digital-glow opacity-80">TR/MIN</div>
            </div>

            {/* Status / Confidence Bar */}
            <div className="w-full mt-4 flex items-center gap-3 px-6">
              <span className="text-[10px] text-zinc-500 uppercase tracking-widest w-12 text-right">Lock</span>
              <div className="flex-1 h-3 bg-zinc-900 border border-zinc-800 rounded-sm overflow-hidden flex">
                <div 
                  className="h-full bg-amber-500 transition-all duration-150 ease-out border-r border-amber-300"
                  style={{ width: `${Math.min(100, Math.max(0, confidence * 100))}%`, filter: 'brightness(1.2)' }}
                />
              </div>
            </div>
            
          </div>
          
          <div className="mt-4 text-xs font-bold text-zinc-600 uppercase tracking-widest">
             {state === 'idle' && 'SYSTÈME EN ATTENTE'}
             {state === 'requesting' && 'RÉCUPÉRATION AUDIO...'}
             {state === 'running' && rpm === null && 'ANALYSE DU SPECTRE...'}
             {state === 'running' && rpm !== null && 'SIGNE VITAL DÉTECTÉ'}
          </div>
        </div>

        {/* Start / Stop Control */}
        <div className="mt-16 w-full max-w-sm">
          {!isRunning ? (
            <button
              onClick={start}
              className="w-full py-5 bg-amber-600 hover:bg-amber-500 active:bg-amber-700 text-amber-950 font-bold tracking-[0.2em] text-xl rounded-md transition-colors digital-glow shadow-[0_0_20px_rgba(217,119,6,0.3)] border border-amber-400"
            >
              DÉMARRER
            </button>
          ) : (
            <button
              onClick={stop}
              className="w-full py-5 bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-900 text-zinc-300 font-bold tracking-[0.2em] text-xl rounded-md transition-colors border border-zinc-600 flex items-center justify-center gap-3"
            >
              <ZapOff className="w-6 h-6 text-red-500" /> ARRÊTER
            </button>
          )}
        </div>
      </main>

      {/* Configuration Panel */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-[#0a0a0a] border-t sm:border border-zinc-800 w-full max-w-md sm:rounded-lg shadow-2xl animate-in slide-in-from-bottom-8 sm:slide-in-from-bottom-0">
            <div className="flex justify-between items-center p-4 border-b border-zinc-900">
              <h2 className="text-sm text-zinc-300 font-bold tracking-widest uppercase">Configuration Moteur</h2>
              <button onClick={() => setShowSettings(false)} className="text-zinc-500 hover:text-zinc-300 px-3 py-1 bg-zinc-900 rounded-sm">X</button>
            </div>
            
            <div className="p-6 space-y-6">
              
              {/* Engine Cycles */}
              <div className="space-y-2">
                <label className="text-xs uppercase tracking-widest text-zinc-500">Cycle Moteur</label>
                <div className="grid grid-cols-2 gap-2">
                  <button 
                    onClick={() => updateConfig({ cycle: 2 })}
                    className={`block w-full py-3 text-sm font-bold border rounded-sm transition-colors ${config.cycle === 2 ? 'border-amber-500 text-amber-500 bg-amber-950/20' : 'border-zinc-800 text-zinc-500 hover:border-zinc-700'}`}
                  >
                    2 TEMPS
                  </button>
                  <button 
                    onClick={() => updateConfig({ cycle: 4 })}
                    className={`block w-full py-3 text-sm font-bold border rounded-sm transition-colors ${config.cycle === 4 ? 'border-amber-500 text-amber-500 bg-amber-950/20' : 'border-zinc-800 text-zinc-500 hover:border-zinc-700'}`}
                  >
                    4 TEMPS
                  </button>
                </div>
              </div>

              {/* Cylinders */}
              <div className="space-y-2">
                <label className="text-xs uppercase tracking-widest text-zinc-500">Nb de Cylindres</label>
                <input 
                  type="number" 
                  min="1" max="12" 
                  value={config.cylinders}
                  onChange={(e) => updateConfig({ cylinders: Math.max(1, Math.min(12, parseInt(e.target.value) || 1)) })}
                  className="w-full bg-zinc-900 border border-zinc-800 px-4 py-3 text-amber-500 font-bold focus:outline-none focus:border-amber-500 rounded-sm"
                />
              </div>

              {/* Range Hint */}
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                <div className="flex justify-between items-baseline">
                  <label className="text-xs uppercase tracking-widest text-zinc-500">Plage (tr/min)</label>
                  <span className="text-xs text-zinc-400">Diminue l'effort CPU</span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] text-zinc-600 block mb-1">MIN</label>
                    <input 
                      type="number" 
                      min="100" max={config.maxRpm - 1} step="100"
                      value={config.minRpm}
                      onChange={(e) => updateConfig({ minRpm: Number(e.target.value) })}
                      className="w-full bg-zinc-900 border border-zinc-800 px-4 py-3 text-amber-500 font-bold focus:outline-none focus:border-amber-500 rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-zinc-600 block mb-1">MAX</label>
                    <input 
                      type="number" 
                      min={config.minRpm + 1} max="20000" step="100"
                      value={config.maxRpm}
                      onChange={(e) => updateConfig({ maxRpm: Number(e.target.value) })}
                      className="w-full bg-zinc-900 border border-zinc-800 px-4 py-3 text-amber-500 font-bold focus:outline-none focus:border-amber-500 rounded-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Toggles */}
              <div className="pt-4 border-t border-zinc-800 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-widest text-zinc-500">Filtre passe-bas (500Hz)</span>
                  <button 
                    onClick={() => updateConfig({ lowPassFilter: !config.lowPassFilter })}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${config.lowPassFilter ? 'bg-amber-500' : 'bg-zinc-800'}`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${config.lowPassFilter ? 'translate-x-6' : 'translate-x-1'}`} />
                  </button>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase tracking-widest text-zinc-500">Sensibilité</span>
                    <span className="text-xs text-amber-500 font-bold">{(config.sensitivity * 100).toFixed(0)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.1" max="0.9" step="0.05"
                    value={config.sensitivity}
                    onChange={(e) => updateConfig({ sensitivity: Number(e.target.value) })}
                    className="w-full"
                  />
                  <p className="text-[10px] text-zinc-500 leading-tight">
                    Augmentez si le RPM saute trop, diminuez si l'affichage reste sur "-----" lors de l'accélération.
                  </p>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}
    </div>
  );
}
