// CONFIG: coloque aqui o IP/porta do seu backend
const BACKEND_URL = "http://localhost:4120/"; // <--- ajuste conforme seu ambiente

// Poll interval (ms)
const INTERVAL = 1000;

let paused = false;
let chart;
let timer = null;
let controller = null;


// cria arrays circulares para armazenar dados
const MAX_POINTS = 60; // número de pontos no gráfico (últimos 60 amostras)
const labels = Array(MAX_POINTS).fill('').map((_,i)=>''); // labels vazios, o chart mostrará apenas o eixo tempo
const rxData = new Array(MAX_POINTS).fill(null);
const txData = new Array(MAX_POINTS).fill(null);

function formatBps(bps){
    if (bps === null || bps === undefined) return "-- bps";
    if (bps < 1000) return bps + " bps";
    if (bps < 1_000_000) return (bps/1000).toFixed(1) + " Kbps";
    if (bps < 1_000_000_000) return (bps/1_000_000).toFixed(2) + " Mbps";
    return (bps/1_000_000_000).toFixed(2) + " Gbps";
}

function initChart(){
    const ctx = document.getElementById('bwChart').getContext('2d');

    chart = new Chart(ctx, {
    type: 'line',
    data: {
        labels: labels,
        datasets: [
        {
            label: 'Download (Mbps)',
            data: rxData,
            tension: 0.3,
            borderWidth: 2,
            borderColor: '#2b6cb0',
            fill: false,
            pointRadius: 2,
        },
        {
            label: 'Upload (Mbps)',
            data: txData,
            tension: 0.3,
            borderWidth: 2,
            borderColor: '#4a5568',
            fill: false,
            pointRadius: 2,
        }
        ]
    },
    options: {
        maintainAspectRatio: false,
        animation:false,
        responsive:true,
        scales: {
        y: {
            title: { display: true, text: 'Mbps' },
            beginAtZero: true
        },
        x: {
            display: true,
            title: { display: true, text: 'Tempo' }
        }
        },
        plugins: {
        tooltip: {
            enabled: true,
            callbacks: {
            label: function(ctx){
                const valMbps = ctx.parsed.y;
                return ctx.dataset.label + ': ' + valMbps.toFixed(2) + ' Mbps';
            },
            afterBody: function(items){
                // adicionalmente mostramos o timestamp e valores em bps
                const d = new Date();
                return ['Hora: ' + d.toLocaleTimeString()];
            }
            }
        },
        legend: { position: 'top' }
        }
    }
    });
}

async function pollOnce(){
  if (paused) return;

  controller = new AbortController();

  try {
    const res = await fetch(BACKEND_URL, { 
      method: 'GET',
      signal: controller.signal 
    });

    if (!res.ok) throw new Error('HTTP ' + res.status);

    const data = await res.json();

    document.getElementById("server-ip").innerText = data.mikrotik_ip;
    document.getElementById("interface").innerText = data.interface;

    document.getElementById('status-text').textContent = 'Conectado';

    const now = new Date();
    const nowStr = now.toLocaleTimeString();

    document.getElementById('last-read').textContent = nowStr;
    document.getElementById('last-read-footer').textContent = nowStr;

    const download_bps = Number((data.download_bps ?? data.download) || 0);
    const upload_bps   = Number((data.upload_bps ?? data.upload) || 0);

    document.getElementById('download-num').textContent = formatBps(download_bps);
    document.getElementById('upload-num').textContent = formatBps(upload_bps);

    document.getElementById('download-metric').textContent = (download_bps/1_000_000).toFixed(3) + ' Mbps';
    document.getElementById('upload-metric').textContent   = (upload_bps/1_000_000).toFixed(3) + ' Mbps';

    const rx_mbps = download_bps / 1_000_000;
    const tx_mbps = upload_bps / 1_000_000;

    rxData.shift(); rxData.push(rx_mbps);
    txData.shift(); txData.push(tx_mbps);

    chart.update('none');

  } catch (err) {
    if (err.name === "AbortError") {
      console.log("Requisição abortada.");
    } else {
      document.getElementById('status-text').textContent = '' + err.message;
    }
  }
}

function startPolling(){
  if (timer) clearInterval(timer);
  timer = setInterval(pollOnce, INTERVAL);
}

function stopPolling(){
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

document.getElementById('pauseBtn').addEventListener('click', function(){
  paused = !paused;

  if (paused) {
    // Cancela a requisição atual imediatamente
    if (controller) controller.abort();
    this.textContent = 'Retomar';
    stopPolling(); // para imediatamente
  } else {
    this.textContent = 'Pausar';
    pollOnce();      // faz uma leitura imediata
    startPolling();  // volta o loop
  }
});

// inicializa tudo
initChart();
// preencher arrays com zeros para primeira render
for(let i=0;i<MAX_POINTS;i++){ rxData[i]=0; txData[i]=0; }
chart.update();

// faz uma chamada imediata e depois inicia polling
(async ()=>{
    await pollOnce();
    startPolling();
})();