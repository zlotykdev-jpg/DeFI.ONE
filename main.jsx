import { StrictMode, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

const YIELDS_API_URL = 'https://yields.llama.fi/pools'
const NETWORKS = ['Ethereum', 'Base', 'Arbitrum', 'Solana', 'Avalanche', 'Polygon']

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const compactUsdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
})

const chartDateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

function getLocalRisk(pool) {
  const tvl = Number(pool.tvlUsd) || 0
  const apy = Number(pool.apy) || 0

  if (pool.ilRisk === 'no' && pool.exposure === 'single' && tvl >= 10_000_000 && apy <= 15) return 'Low'
  if (pool.ilRisk === 'yes' || pool.exposure === 'multi' || tvl < 1_000_000 || apy > 30) return 'High'
  return 'Medium'
}

function hasStablecoin(pool, asset) {
  const symbol = String(pool.symbol || '').toUpperCase()
  return symbol === asset || symbol.startsWith(`${asset}.`) || symbol.startsWith(`${asset}-`) || symbol.includes(`/${asset}`)
}

function App() {
  const [amount, setAmount] = useState('10000')
  const [asset, setAsset] = useState('USDC')
  const [network, setNetwork] = useState('Ethereum')
  const [risk, setRisk] = useState('Low')
  const [pools, setPools] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [selectedPoolId, setSelectedPoolId] = useState('')
  const [history, setHistory] = useState([])
  const [historyStatus, setHistoryStatus] = useState('idle')

  useEffect(() => {
    const controller = new AbortController()

    async function loadPools() {
      try {
        setStatus('loading')
        setError('')
        const response = await fetch(YIELDS_API_URL, { signal: controller.signal })
        if (!response.ok) throw new Error(`DeFiLlama responded with ${response.status}`)

        const payload = await response.json()
        if (!Array.isArray(payload.data)) throw new Error('DeFiLlama returned an unexpected response')

        setPools(payload.data)
        setStatus('success')
      } catch (loadError) {
        if (loadError.name === 'AbortError') return
        setError('Unable to load live yield data. Please try again shortly.')
        setStatus('error')
      }
    }

    loadPools()
    return () => controller.abort()
  }, [])

  const opportunities = useMemo(() => pools
    .filter((pool) => (
      pool.stablecoin === true
      && hasStablecoin(pool, asset)
      && pool.chain === network
      && Number.isFinite(Number(pool.apy))
      && Number(pool.apy) > 0
      && Number.isFinite(Number(pool.tvlUsd))
      && Number(pool.tvlUsd) > 0
      && getLocalRisk(pool) === risk
    ))
    .sort((a, b) => Number(b.apy) - Number(a.apy))
    .slice(0, 8), [pools, asset, network, risk])

  const featuredOpportunities = useMemo(() => pools
    .filter((pool) => (
      pool.stablecoin === true
      && hasStablecoin(pool, asset)
      && Number.isFinite(Number(pool.apy))
      && Number(pool.apy) > 0
      && Number.isFinite(Number(pool.tvlUsd))
      && Number(pool.tvlUsd) > 0
    ))
    .sort((a, b) => Number(b.apy) - Number(a.apy))
    .slice(0, 4), [pools, asset])

  const investment = Number.parseFloat(amount) || 0
  const selectedPool = opportunities.find((pool) => pool.pool === selectedPoolId) || opportunities[0]
  const currentApy = selectedPool ? Number(selectedPool.apy) : 0
  const yearlyYield = investment * (currentApy / 100)
  const totalValue = investment + yearlyYield
  const chartPoints = useMemo(() => history
    .filter((point) => Number.isFinite(Number(point.apy)) && !Number.isNaN(new Date(point.timestamp).getTime()))
    .slice(-90), [history])

  const chartPath = useMemo(() => {
    if (chartPoints.length < 2) return ''

    const values = chartPoints.map((point) => Number(point.apy))
    const min = Math.min(...values)
    const max = Math.max(...values)
    const range = max - min || 1
    return chartPoints.map((point, index) => {
      const x = (index / (chartPoints.length - 1)) * 560
      const y = 148 - ((Number(point.apy) - min) / range) * 132
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`
    }).join(' ')
  }, [chartPoints])

  useEffect(() => {
    if (!selectedPool?.pool) {
      setHistory([])
      setHistoryStatus('idle')
      return undefined
    }

    const controller = new AbortController()

    async function loadHistory() {
      try {
        setHistory([])
        setHistoryStatus('loading')
        const response = await fetch(`https://yields.llama.fi/chart/${selectedPool.pool}`, { signal: controller.signal })
        if (!response.ok) throw new Error('Historical APY request failed')
        const payload = await response.json()
        const points = Array.isArray(payload.data) ? payload.data : []
        setHistory(points)
        setHistoryStatus(points.some((point) => Number.isFinite(Number(point.apy))) ? 'success' : 'unavailable')
      } catch (historyError) {
        if (historyError.name === 'AbortError') return
        setHistoryStatus('unavailable')
      }
    }

    loadHistory()
    return () => controller.abort()
  }, [selectedPool?.pool])

  return (
    <main className="page-shell">
      <nav className="nav" aria-label="Main navigation">
        <a className="brand" href="#top" aria-label="DeFi Light home">
          <span className="brand-mark">*</span>
          DeFi Light
        </a>
        <span className="nav-label">Stablecoin yield, made clear.</span>
      </nav>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow"><span /> SIMPLE STABLECOIN GROWTH</p>
          <h1>Put your stablecoins<br />to work - simply.</h1>
          <p className="intro">
            Estimate what your USDC or USDT could earn over a year, without the noise of a complex dashboard.
          </p>
          <div className="trust-row">
            <div className="avatars" aria-hidden="true"><i>o</i><i>o</i><i>o</i></div>
            <span>Designed for thoughtful investors</span>
          </div>
        </div>

        <section className="calculator" aria-labelledby="calculator-title">
          <div className="card-heading">
            <div>
              <p className="card-kicker">LIVE YIELD ESTIMATOR</p>
              <h2 id="calculator-title">See your potential</h2>
            </div>
            <span className="sparkle">*</span>
          </div>

          <label className="field-label" htmlFor="amount">Investment amount</label>
          <div className="amount-field">
            <span>$</span>
            <input id="amount" inputMode="decimal" type="number" min="0" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>

          <div className="preference-grid">
            <div className="control-field">
              <label className="field-label" htmlFor="asset">Stablecoin</label>
              <select id="asset" value={asset} onChange={(event) => setAsset(event.target.value)}>
                <option>USDC</option>
                <option>USDT</option>
              </select>
            </div>
            <div className="control-field">
              <label className="field-label" htmlFor="network">Network</label>
              <select id="network" value={network} onChange={(event) => setNetwork(event.target.value)}>
                {NETWORKS.map((item) => <option key={item}>{item}</option>)}
              </select>
            </div>
            <div className="control-field">
              <label className="field-label" htmlFor="risk">Risk level</label>
              <select id="risk" value={risk} onChange={(event) => setRisk(event.target.value)}>
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
            </div>
          </div>

          <div className="apy-row">
            <span className="field-label">Current APY</span>
            <div className="apy-input live-apy" aria-live="polite">
              <strong>{selectedPool ? `${currentApy.toFixed(2)}%` : '-'}</strong>
              <span>live</span>
            </div>
          </div>

          <div className="result" aria-live="polite">
            <div>
              <span>Estimated yearly yield</span>
              <strong>{currencyFormatter.format(yearlyYield)}</strong>
            </div>
            <div className="result-total">
              <span>Value after 1 year</span>
              <b>{currencyFormatter.format(totalValue)}</b>
            </div>
          </div>
          <div className="selection-summary" aria-label="Selected investment preferences">
            <span>{asset}</span><i>-</i><span>{network}</span><i>-</i><span>{risk} local risk</span>
          </div>
          <p className="disclaimer">APY is live DeFiLlama data. Local risk estimate is not supplied by DeFiLlama or investment advice.</p>
        </section>
      </section>

      <section className="strategies" aria-labelledby="strategies-title">
        <div className="strategies-heading">
          <div>
            <p className="eyebrow"><span /> LIVE OPPORTUNITIES</p>
            <h2 id="strategies-title">Explore stablecoin strategies</h2>
          </div>
          <p>Filtered by your selected stablecoin, network, and local risk estimate.</p>
        </div>

        {status === 'loading' && <div className="data-message">Loading live yield opportunities...</div>}
        {status === 'error' && <div className="data-message error-message">{error}</div>}
        {status === 'success' && opportunities.length === 0 && (
          <div className="data-message">No valid opportunities match these filters right now. Try another network or risk level.</div>
        )}

        {status === 'success' && opportunities.length > 0 && (
          <div className="strategy-grid">
            {opportunities.map((pool) => {
              const poolApy = Number(pool.apy)
              const cardYield = investment * (poolApy / 100)
              const localRisk = getLocalRisk(pool)

              return (
                <article
                  className={`strategy-card ${selectedPool?.pool === pool.pool ? 'selected-strategy' : ''}`}
                  key={pool.pool}
                  onClick={() => setSelectedPoolId(pool.pool)}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelectedPoolId(pool.pool) }}
                  role="button"
                  tabIndex="0"
                  aria-pressed={selectedPool?.pool === pool.pool}
                >
                  <div className="strategy-topline">
                    <span className="protocol-mark">{String(pool.project || '?').slice(0, 1).toUpperCase()}</span>
                    <span className={`risk risk-${localRisk.toLowerCase()}`}>{localRisk} risk</span>
                  </div>
                  <h3>{pool.project || 'Unknown protocol'}</h3>
                  <div className="strategy-meta">
                    <span>{pool.symbol || asset}</span><i>-</i><span>{pool.chain || network}</span>
                  </div>
                  <div className="strategy-stats">
                    <div><span>Current APY</span><strong>{poolApy.toFixed(2)}%</strong></div>
                    <div><span>TVL</span><strong>{compactUsdFormatter.format(Number(pool.tvlUsd))}</strong></div>
                  </div>
                  <div className="strategy-yield">
                    <span>Est. yearly yield</span>
                    <strong>{currencyFormatter.format(cardYield)}</strong>
                  </div>
                  <p className="risk-source">Risk: local classification, not API data</p>
                </article>
              )
            })}
          </div>
        )}
        {status === 'success' && selectedPool && (
          <section className="history-panel" aria-labelledby="history-title">
            <div className="history-heading">
              <div>
                <p className="card-kicker">DEFI LLAMA HISTORY</p>
                <h3 id="history-title">Historical APY: {selectedPool.project}</h3>
              </div>
              <span>{selectedPool.symbol} - {selectedPool.chain}</span>
            </div>
            {historyStatus === 'loading' && <p className="history-message">Loading historical APY...</p>}
            {historyStatus === 'unavailable' && <p className="history-message">Historical APY is unavailable for this opportunity.</p>}
            {historyStatus === 'success' && chartPoints.length > 1 && (
              <div className="chart-wrap">
                <div className="chart-labels"><span>{chartPoints[0].apy.toFixed(2)}% to {chartPoints.at(-1).apy.toFixed(2)}%</span><span>Last {chartPoints.length} observations</span></div>
                <svg className="apy-chart" viewBox="0 0 560 160" role="img" aria-label="Historical APY line chart">
                  <path className="chart-grid" d="M 0 16 H 560 M 0 82 H 560 M 0 148 H 560" />
                  <path className="chart-line" d={chartPath} />
                </svg>
                <div className="chart-dates"><span>{chartDateFormatter.format(new Date(chartPoints[0].timestamp))}</span><span>{chartDateFormatter.format(new Date(chartPoints.at(-1).timestamp))}</span></div>
              </div>
            )}
            {historyStatus === 'success' && chartPoints.length < 2 && <p className="history-message">Historical APY is unavailable for this opportunity.</p>}
          </section>
        )}
        <p className="strategies-note">Live APY and TVL: DeFiLlama Yields API. Data is informational and may change quickly.</p>
      </section>

      <footer><span>DeFi Light</span><span>-</span><span>Clarity for your digital dollars</span></footer>
    </main>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode><App /></StrictMode>,
)
