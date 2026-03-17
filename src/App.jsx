import { useEffect, useRef, useState } from 'react';
import './App.css';
import { URL as GEMINI_URL } from './constant'; 
import RecentSearch from './components/RecentSearch';
import QuestionAnswer from './components/QuestionAnswer';

function App() {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState([]);
  const [recentHistory, setRecentHistory] = useState([]);
  const [loader, setLoader] = useState(false);
  const [videoMode, setVideoMode] = useState(false);
  const [darkMode, setDarkMode] = useState('dark');
  
  // transcriptRef holds the PDF text/Video text without causing re-renders
  const transcriptRef = useRef(''); 
  const scrollToAns = useRef();

  // 1. Sync History on Load
  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem('history')) || [];
    setRecentHistory(saved);
  }, []);

  const isYoutubeLink = (text) => text.includes("youtube.com") || text.includes("youtu.be");

  // 2. Optimized File Upload (Handshake with your fixed server.js)
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('resume', file);

    setLoader(true);
    try {
      const res = await fetch("http://localhost:5000/upload-resume", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (res.ok) {
        transcriptRef.current = data.transcript;
        setVideoMode(true);
        // We use an array for 'text' to match your QuestionAnswer mapping logic
        setResult(prev => [...prev, { 
          type: 'a', 
          text: [`✅ **Success: ${file.name} analyzed.**\n\nI have indexed your professional background. You can now ask questions like "Summarize my experience" or "What roles suit me?"`] 
        }]);
      } else {
        alert(data.message);
      }
    } catch (err) {
      alert("Backend connection error. Is server.js running?");
    } finally {
      setLoader(false);
    }
  };

  // 3. Core Logic: Handles YouTube, PDF-Context, and General Chat
  const askQuestion = async (historyItem = null) => {
    const payloadData = (historyItem || question)?.trim();
    if (!payloadData) return;

    // Update LocalStorage History
    if (!historyItem) {
      const updated = [payloadData, ...recentHistory.filter(h => h !== payloadData)].slice(0, 15);
      setRecentHistory(updated);
      localStorage.setItem('history', JSON.stringify(updated));
    }

    setLoader(true);

    try {
      // SCENARIO A: User pastes a YouTube Link
      if (isYoutubeLink(payloadData)) {
        const res = await fetch("http://localhost:5000/load-video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: payloadData })
        });
        const data = await res.json();
        if (res.ok) {
          transcriptRef.current = data.transcript;
          setVideoMode(true);
          setResult(prev => [...prev, { type: 'q', text: payloadData }, { type: 'a', text: ["✅ Video context loaded! Ask me anything about it."] }]);
        }
      } 
      // SCENARIO B: We have a PDF or Video Loaded (Context Mode)
      else if (videoMode) {
        const res = await fetch("http://localhost:5000/ask-video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: payloadData, transcript: transcriptRef.current })
        });
        const data = await res.json();
        setResult(prev => [...prev, { type: 'q', text: payloadData }, { type: 'a', text: [data.answer] }]);
      } 
      // SCENARIO C: General AI Chat
      else {
        const res = await fetch(GEMINI_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: payloadData }] }] })
        });
        const data = await res.json();
        const rawText = data.candidates[0]?.content?.parts[0]?.text || "No response found.";
        setResult(prev => [...prev, { type: 'q', text: payloadData }, { type: 'a', text: [rawText] }]);
      }
    } catch (error) {
      console.error("Fetch Error:", error);
    } finally {
      setQuestion('');
      setLoader(false);
      // Auto-scroll logic
      setTimeout(() => {
        if (scrollToAns.current) {
          scrollToAns.current.scrollTop = scrollToAns.current.scrollHeight;
        }
      }, 150);
    }
  };

  return (
    <div className={darkMode}>
      <div className='grid grid-cols-5 h-screen bg-white dark:bg-zinc-900 transition-colors'>
        
        {/* Recent Search Sidebar */}
        <RecentSearch 
          recentHistory={recentHistory} 
          setRecentHistory={setRecentHistory} 
          setSelectedHistory={(val) => askQuestion(val)} 
        />
        
        <div className="col-span-4 flex flex-col h-screen p-6 relative">
          
          {/* Header */}
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-blue-500">
              {videoMode ? "📄 Document Intelligence" : "🤖 Career AI Assistant"}
            </h1>
            {videoMode && (
              <button 
                onClick={() => { setVideoMode(false); transcriptRef.current = ''; setResult([]); }} 
                className="bg-red-500/10 text-red-500 border border-red-500/30 px-4 py-1 rounded-full text-sm hover:bg-red-500 hover:text-white transition-all"
              >
                Clear Context
              </button>
            )}
          </div>

          {/* Chat Area */}
          <div ref={scrollToAns} className="flex-1 overflow-y-auto space-y-4 px-4 dark:text-zinc-200 text-zinc-800 scroll-smooth">
            <ul>
              {result.map((item, index) => (
                <QuestionAnswer key={index} item={item} />
              ))}
            </ul>
            {loader && (
              <div className="p-4 text-cyan-500 animate-pulse font-medium">
                AI is analyzing...
              </div>
            )}
          </div>

          {/* Input Bar */}
          <div className="mt-4 flex justify-center">
            <div className="dark:bg-zinc-800 bg-zinc-100 w-full max-w-2xl p-2 rounded-full border border-zinc-700 flex h-16 shadow-2xl items-center px-4">
              
              {/* PDF Upload Button */}
              <input 
                type="file" 
                id="resume-upload" 
                className="hidden" 
                accept=".pdf" 
                onChange={handleFileUpload} 
              />
              <label htmlFor="resume-upload" className="p-2 cursor-pointer hover:bg-zinc-700 rounded-full transition-all mr-2 group">
                <svg xmlns="http://www.w3.org/2000/svg" height="24" viewBox="0 -960 960 960" width="24" className="fill-zinc-400 group-hover:fill-cyan-400">
                  <path d="M720-330q0 104-73 177T470-80q-104 0-177-73t-73-177v-370q0-75 52.5-127.5T400-880q75 0 127.5 52.5T580-700v350q0 46-32 78t-78 32q-46 0-78-32t-32-78v-350h60v350q0 21 14.5 35.5T470-300q21 0 35.5-14.5T520-350v-350q0-50-35-85t-85-35q-50 0-85 35t-35 85v370q0 79 55.5 134.5T470-140q79 0 134.5-55.5T660-330v-370h60v370Z"/>
                </svg>
              </label>

              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && askQuestion()}
                className="w-full h-full bg-transparent outline-none dark:text-zinc-100 text-zinc-800 placeholder-zinc-500"
                placeholder={videoMode ? "Ask about the document..." : "Ask anything or upload Resume..."}
              />
              
              <button 
                onClick={() => askQuestion()} 
                disabled={loader}
                className="px-6 font-bold text-cyan-500 hover:text-cyan-300 disabled:text-zinc-600 transition-colors"
              >
                Ask
              </button>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

export default App;