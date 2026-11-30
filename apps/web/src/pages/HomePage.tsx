import { useCallback } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon.tsx'
import { useApi } from '../lib/api-context.ts'
import { formatDateTimeBolivia } from '../lib/format.ts'
import { contenidoConfiable } from '../features/alertas/estado.ts'
import { EstadoBadge } from '../features/alertas/EstadoBadge.tsx'
import { useCarga } from '../features/alertas/useCarga.ts'
import { cargarAlertas } from '../features/alertas/verificar.ts'
import { DEPARTAMENTO_ETIQUETAS, TIPO_ALERTA_ETIQUETAS } from '@alertasegura/shared'

const benefits = [
  { icon: 'shield', title: 'Alertas verificables', description: 'El navegador comprueba la firma, la confianza del emisor y el estado de cada alerta.' },
  { icon: 'file', title: 'Firma digital', description: 'Cada publicación conserva evidencia para revisar su autenticidad e integridad.' },
  { icon: 'pin', title: 'Consulta por ubicación', description: 'Filtra por departamento y nivel para encontrar información relevante.' },
  { icon: 'layers', title: 'Trazabilidad', description: 'Consulta el detalle y la evidencia de verificación de cada publicación.' },
] as const

function ProductPreview() {
  return (
    <div className="product-preview" aria-label="Vista ilustrativa de la consulta de alertas">
      <div className="preview-screen">
        <div className="preview-topbar"><span className="preview-brand-dot">AS</span><strong>AlertaSegura</strong><span className="preview-country">Bolivia</span></div>
        <div className="preview-body">
          <div className="preview-sidebar"><span className="preview-side-active"><Icon name="bell" /> Alertas</span><span><Icon name="pin" /> Ubicación</span><span><Icon name="shield" /> Verificar</span></div>
          <div className="preview-content">
            <div className="preview-heading"><span><strong>Alertas en Bolivia</strong><small>Consulta pública y verificable</small></span><span className="preview-live"><i /> Verificación local</span></div>
            <div className="preview-dashboard">
              <div className="preview-map-wrap"><svg className="bolivia-map" viewBox="0 0 260 265" role="img" aria-label="Mapa ilustrativo de Bolivia"><path d="M77 14 102 20 113 8 135 17 150 34 174 30 190 49 184 69 207 80 200 103 227 119 215 144 232 161 205 172 202 193 178 206 163 239 139 228 121 250 105 232 81 232 68 215 42 209 44 183 27 168 33 145 18 125 40 114 35 91 56 82 52 56 73 43Z" fill="#f7fbff" stroke="#8eabc6" strokeWidth="3" strokeLinejoin="round"/><path d="m61 85 51 25 51-9 42 26M42 163l64-20 54 25 48 3M105 232l8-89-1-33M163 239l-3-71 3-67" fill="none" stroke="#d9e5ef" strokeWidth="2"/><circle cx="82" cy="147" r="20" fill="#dcefff"/><circle cx="82" cy="147" r="9" fill="#1583c2"/><circle cx="169" cy="122" r="21" fill="#ffe0e0"/><circle cx="169" cy="122" r="9" fill="#e73543"/><circle cx="144" cy="193" r="16" fill="#fff0cb"/><circle cx="144" cy="193" r="7" fill="#e8a52c"/></svg><span className="map-caption">Explora por departamento</span></div>
              <div className="preview-example-list"><div className="preview-example"><span className="example-icon blue"><Icon name="cloud" /></span><span><strong>Consulta de alertas</strong><small>Información por región</small></span></div><div className="preview-example"><span className="example-icon red"><Icon name="shield" /></span><span><strong>Firma comprobada</strong><small>Verificación en el navegador</small></span></div><div className="preview-example"><span className="example-icon green"><Icon name="file" /></span><span><strong>Evidencia disponible</strong><small>Detalle de cada publicación</small></span></div></div>
            </div>
          </div>
        </div>
      </div>
      <div className="preview-base" />
      <span className="preview-label">Vista ilustrativa</span>
    </div>
  )
}

function RecentAlerts() {
  const api = useApi()
  const load = useCallback(() => cargarAlertas(api), [api])
  const carga = useCarga(load)
  const recientes = carga.status === 'ready' ? carga.data.data.slice(0, 3) : []

  return (
    <section className="home-recent" aria-labelledby="recent-title">
      <div className="section-heading"><div><span className="eyebrow"><Icon name="bell" /> Consulta pública</span><h2 id="recent-title">Alertas recientes en Bolivia</h2><p>Publicaciones consultadas y comprobadas en tu navegador.</p></div><Link className="text-link" to="/alertas">Ver todas las alertas <Icon name="arrow" /></Link></div>
      {carga.status === 'loading' && <div className="recent-empty" role="status">Cargando y verificando alertas…</div>}
      {carga.status === 'error' && <div className="recent-empty" role="status">No se pudieron cargar las alertas en este momento. <Link to="/alertas">Abrir consulta de alertas</Link></div>}
      {carga.status === 'ready' && <>
        {carga.data.fuente === 'guardada' && <p className="alert warn">Sin conexión: se comprueban las firmas de las copias guardadas, pero no su vigencia actual.</p>}
        {recientes.length === 0 ? <div className="recent-empty">No hay alertas publicadas en este momento. <Link to="/alertas">Abrir consulta</Link></div> : <div className="recent-grid">{recientes.map((item) => {
          const alerta = contenidoConfiable(item)
          return <article className="recent-card" key={item.id}><div className="recent-card-top"><span className="recent-icon"><Icon name={alerta?.tipo === 'INCENDIO_FORESTAL' ? 'fire' : 'bell'} /></span><EstadoBadge estado={item.estadoMostrado} /></div><h3>{alerta ? TIPO_ALERTA_ETIQUETAS[alerta.tipo] : 'Alerta sin contenido verificable'}</h3><p className="recent-location"><Icon name="pin" /> {alerta ? DEPARTAMENTO_ETIQUETAS[alerta.zona.departamento] : 'Consulta la evidencia'}</p><p className="recent-message">{alerta ? alerta.mensaje : 'No se muestra contenido cuya autenticidad no se pudo confirmar.'}</p><div className="recent-card-bottom"><span><Icon name="clock" /> {alerta ? formatDateTimeBolivia(alerta.emitida_en) : 'Estado por revisar'}</span><Link to={`/alertas/${item.id}`} aria-label={`Ver evidencia de ${alerta ? TIPO_ALERTA_ETIQUETAS[alerta.tipo] : 'la alerta'}`}>Ver evidencia <Icon name="arrow" /></Link></div></article>
        })}</div>}
      </>}
    </section>
  )
}

export function HomePage() {
  return <>
    <section className="hero-section"><div className="container hero-grid"><div className="hero-copy"><span className="eyebrow hero-eyebrow"><span className="eyebrow-line" /> Plataforma de alertas para Bolivia</span><h1 aria-label="Alertas verificadas, información confiable">Alertas verificadas,<br /><span>información confiable.</span></h1><p className="hero-lead">Consulta alertas de riesgo y comprueba su autenticidad directamente en tu navegador. Información clara para tomar decisiones con confianza.</p><div className="hero-actions"><Link className="button primary hero-button" to="/alertas"><Icon name="search" /> Consultar alertas</Link><Link className="button secondary hero-button" to="/#como-funciona"><Icon name="activity" /> Cómo funciona</Link></div><div className="hero-assurances"><span><Icon name="shield" /> Información verificable</span><span><Icon name="file" /> Firma digital</span><span><Icon name="lock" /> Consulta segura</span></div></div><ProductPreview /></div></section>
    <section className="benefits-section container" aria-label="Beneficios de AlertaSegura"><div className="benefits-grid">{benefits.map((benefit) => <article className="benefit-card" key={benefit.title}><span className="benefit-icon"><Icon name={benefit.icon} /></span><div><h2>{benefit.title}</h2><p>{benefit.description}</p></div></article>)}</div></section>
    <div className="container"><RecentAlerts /></div>
    <section id="como-funciona" className="how-section"><div className="container how-grid"><div><span className="eyebrow"><Icon name="shield" /> Confianza comprobable</span><h2>La confianza se puede verificar.</h2><p>AlertaSegura revisa la firma y el estado de cada alerta antes de presentarla. También puedes comprobar un enlace que hayas recibido y explorar cómo funciona la verificación.</p><div className="how-actions"><Link className="button primary" to="/v"><Icon name="link" /> Verificar una alerta</Link><Link className="text-link" to="/laboratorio/criptografia">Explorar el laboratorio <Icon name="arrow" /></Link></div></div><div className="how-steps"><div><span>01</span><div><h3>Consulta</h3><p>Busca alertas publicadas y filtra por zona o nivel.</p></div></div><div><span>02</span><div><h3>Comprueba</h3><p>La firma digital y el estado se revisan en tu navegador.</p></div></div><div><span>03</span><div><h3>Revisa la evidencia</h3><p>Abre el detalle para conocer el resultado de la verificación.</p></div></div></div></div></section>
    <section className="trust-band"><div className="container trust-band-inner"><span className="trust-band-mark"><Icon name="shield" /></span><div><h2>Información que puedes comprobar</h2><p>Consulta pública, verificación local y evidencia visible para cada alerta.</p></div><Link className="button trust-band-button" to="/alertas">Ver alertas</Link></div></section>
  </>
}
