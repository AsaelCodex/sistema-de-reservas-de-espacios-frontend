import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthContext.ts'
import { crearOperacionesSesion } from '../notificaciones/operacionesSesion.ts'
import { formatearInstanteSantoDomingo } from '../permisos/types/permisos.ts'
import { listarUsuarios, type UsuarioAdministrado } from '../usuarios/usuariosService.ts'
import {
  ENTIDADES_AUDITORIA,
  ETIQUETAS_ENTIDAD_AUDITORIA,
  FILTROS_AUDITORIA_VACIOS,
  etiquetaAccionAuditoria,
  etiquetaEntidadAuditoria,
  filtrosAuditoriaIguales,
  formatearValorAuditoriaTexto,
  mensajeErrorAuditoria,
  normalizarFiltrosAuditoria,
  tieneErroresFiltrosAuditoria,
  validarFiltrosAuditoria,
  type FiltrosAuditoria,
} from './auditoriaService.ts'
import { crearConsultaAuditoria, type EstadoAuditoria } from './consultaAuditoria.ts'
import './auditoria.css'

function describirFiltrosAplicados(filtros: FiltrosAuditoria): string {
  const partes: string[] = []
  if (filtros.usuarioId) partes.push(`Usuario: ${filtros.usuarioId}`)
  if (filtros.entidad) {
    partes.push(`Entidad: ${etiquetaEntidadAuditoria(filtros.entidad)}`)
  }
  if (filtros.desde && filtros.hasta) {
    partes.push(`Fechas UTC: ${filtros.desde} al ${filtros.hasta}`)
  } else if (filtros.desde) {
    partes.push(`Desde (UTC): ${filtros.desde}`)
  } else if (filtros.hasta) {
    partes.push(`Hasta (UTC): ${filtros.hasta}`)
  }
  return partes.length > 0 ? partes.join(' · ') : 'Sin filtros (todos los registros)'
}

export function AdminAuditView() {
  const { esAdministrador } = useAuth()
  const [filtros, setFiltros] = useState<FiltrosAuditoria>(FILTROS_AUDITORIA_VACIOS)
  const [validacionVisible, setValidacionVisible] = useState(false)
  const [estado, setEstado] = useState<EstadoAuditoria>({ estado: 'inicial' })
  const [expandidos, setExpandidos] = useState<Readonly<Record<string, boolean>>>({})
  const [usuariosPorId, setUsuariosPorId] = useState<
    Readonly<Record<string, UsuarioAdministrado>>
  >({})
  const [consulta] = useState(() => crearConsultaAuditoria(setEstado))
  const [operacionesUsuarios] = useState(() => crearOperacionesSesion())

  const usuarioIdRef = useRef<HTMLInputElement>(null)
  const entidadRef = useRef<HTMLSelectElement>(null)
  const desdeRef = useRef<HTMLInputElement>(null)
  const hastaRef = useRef<HTMLInputElement>(null)

  const errores = validarFiltrosAuditoria(filtros)
  const normalizados = normalizarFiltrosAuditoria(filtros)
  const aplicados = estado.estado === 'inicial' ? null : estado.filtros
  const filtrosEditados =
    aplicados !== null && !filtrosAuditoriaIguales(normalizados, aplicados)
  const listaUsuarios = Object.values(usuariosPorId)

  useEffect(() => {
    if (!esAdministrador) {
      operacionesUsuarios.cancelar()
      consulta.limpiar()
      return
    }

    let activo = true
    queueMicrotask(() => {
      if (!activo) return
      void consulta.consultar(FILTROS_AUDITORIA_VACIOS)
      void operacionesUsuarios.consultar(
        (signal) => listarUsuarios({ signal }),
        (usuarios) => {
          const mapa: Record<string, UsuarioAdministrado> = {}
          for (const usuario of usuarios) {
            mapa[usuario.id.toLowerCase()] = usuario
          }
          setUsuariosPorId(mapa)
        },
        () => {
          // La resolución de nombres es opcional; si falla, se conservan los IDs.
        }
      )
    })

    return () => {
      activo = false
      consulta.cancelar()
      operacionesUsuarios.cancelar()
    }
  }, [consulta, esAdministrador, operacionesUsuarios])

  if (!esAdministrador) {
    return null
  }

  function enviarConsulta(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidacionVisible(true)
    if (tieneErroresFiltrosAuditoria(errores)) {
      if (errores.usuarioId) usuarioIdRef.current?.focus()
      else if (errores.entidad) entidadRef.current?.focus()
      else if (errores.desde) desdeRef.current?.focus()
      else if (errores.hasta) hastaRef.current?.focus()
      return
    }
    setExpandidos({})
    void consulta.consultar(normalizados)
  }

  function actualizarAplicados() {
    const objetivo = aplicados ?? FILTROS_AUDITORIA_VACIOS
    void consulta.consultar(objetivo)
  }

  function limpiarFiltros() {
    setFiltros(FILTROS_AUDITORIA_VACIOS)
    setValidacionVisible(false)
  }

  function alternarDetalle(id: string) {
    setExpandidos((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const errorUsuario = validacionVisible ? errores.usuarioId : undefined
  const errorEntidad = validacionVisible ? errores.entidad : undefined
  const errorDesde = validacionVisible ? errores.desde : undefined
  const errorHasta = validacionVisible ? errores.hasta : undefined

  return (
    <div className="page-stack auditoria" aria-labelledby="auditoria-titulo">
      <header className="page-intro">
        <h1 id="auditoria-titulo">Auditoría</h1>
        <p className="page-subtitle">
          Consulta de solo lectura del historial de acciones registradas en el sistema.
        </p>
      </header>

      <section className="surface-panel" aria-labelledby="auditoria-filtros-titulo">
        <h2 id="auditoria-filtros-titulo" className="auth-section-title">
          Filtros de consulta
        </h2>
        <p id="auditoria-ayuda" className="auth-section-desc">
          Todos los filtros son opcionales. Las fechas Desde y Hasta pueden usarse juntas
          o por separado y abarcan días completos en UTC (ambos incluidos). Las horas de
          los resultados se muestran en horario de Santo Domingo.
        </p>

        <form onSubmit={enviarConsulta} noValidate aria-describedby="auditoria-ayuda">
          <div className="auditoria-filtros">
            <div className="form-field">
              <label htmlFor="auditoria-usuario-id">Usuario (ID opcional)</label>
              <input
                id="auditoria-usuario-id"
                ref={usuarioIdRef}
                name="usuarioId"
                type="text"
                list="auditoria-usuarios-sugeridos"
                placeholder="00000000-0000-0000-0000-000000000000"
                value={filtros.usuarioId}
                aria-invalid={Boolean(errorUsuario)}
                aria-describedby={errorUsuario ? 'auditoria-error-usuario' : undefined}
                onChange={(event) =>
                  setFiltros({ ...filtros, usuarioId: event.currentTarget.value })
                }
              />
              <datalist id="auditoria-usuarios-sugeridos">
                {listaUsuarios.map((usuario) => (
                  <option key={usuario.id} value={usuario.id}>
                    {usuario.nombre} ({usuario.correo})
                  </option>
                ))}
              </datalist>
              {errorUsuario && (
                <span id="auditoria-error-usuario" className="field-error" role="alert">
                  {errorUsuario}
                </span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="auditoria-entidad">Entidad</label>
              <select
                id="auditoria-entidad"
                ref={entidadRef}
                name="entidad"
                value={filtros.entidad}
                aria-invalid={Boolean(errorEntidad)}
                aria-describedby={errorEntidad ? 'auditoria-error-entidad' : undefined}
                onChange={(event) =>
                  setFiltros({ ...filtros, entidad: event.currentTarget.value })
                }
              >
                <option value="">Todas las entidades</option>
                {ENTIDADES_AUDITORIA.map((entidad) => (
                  <option key={entidad} value={entidad}>
                    {ETIQUETAS_ENTIDAD_AUDITORIA[entidad]}
                  </option>
                ))}
              </select>
              {errorEntidad && (
                <span id="auditoria-error-entidad" className="field-error" role="alert">
                  {errorEntidad}
                </span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="auditoria-desde">Desde (día UTC)</label>
              <input
                id="auditoria-desde"
                ref={desdeRef}
                name="desde"
                type="date"
                value={filtros.desde}
                aria-invalid={Boolean(errorDesde)}
                aria-describedby={errorDesde ? 'auditoria-error-desde' : undefined}
                onChange={(event) =>
                  setFiltros({ ...filtros, desde: event.currentTarget.value })
                }
              />
              {errorDesde && (
                <span id="auditoria-error-desde" className="field-error" role="alert">
                  {errorDesde}
                </span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="auditoria-hasta">Hasta (día UTC)</label>
              <input
                id="auditoria-hasta"
                ref={hastaRef}
                name="hasta"
                type="date"
                value={filtros.hasta}
                aria-invalid={Boolean(errorHasta)}
                aria-describedby={errorHasta ? 'auditoria-error-hasta' : undefined}
                onChange={(event) =>
                  setFiltros({ ...filtros, hasta: event.currentTarget.value })
                }
              />
              {errorHasta && (
                <span id="auditoria-error-hasta" className="field-error" role="alert">
                  {errorHasta}
                </span>
              )}
            </div>
          </div>

          <div className="auditoria-acciones">
            <button
              className="btn-primary btn-inline"
              type="submit"
              aria-disabled={estado.estado === 'cargando' && !filtrosEditados}
            >
              Consultar
            </button>
            <button
              className="btn-secondary btn-inline"
              type="button"
              aria-disabled={estado.estado === 'cargando'}
              onClick={actualizarAplicados}
            >
              Actualizar
            </button>
            <button
              className="btn-secondary btn-inline"
              type="button"
              onClick={limpiarFiltros}
            >
              Limpiar filtros
            </button>
          </div>
        </form>

        {aplicados && (
          <p className="auditoria-resumen-filtros" data-testid="auditoria-filtros-aplicados">
            <strong>Filtros aplicados:</strong> {describirFiltrosAplicados(aplicados)}
          </p>
        )}

        {filtrosEditados && (
          <div className="alert alert-info auditoria-aviso-edicion" role="status">
            Los filtros editados todavía no se han aplicado. Pulsa{' '}
            <strong>Consultar</strong> para actualizar el resultado.
          </div>
        )}
      </section>

      <section className="surface-panel" aria-labelledby="auditoria-resultados-titulo">
        <div className="section-toolbar">
          <div>
            <h2 id="auditoria-resultados-titulo" className="auth-section-title">
              Historial de registros
            </h2>
            <p className="auth-section-desc">
              Horas mostradas en horario de Santo Domingo. Abre el detalle de cualquier
              fila para consultar los valores exactos y los identificadores completos.
            </p>
          </div>
        </div>

        {estado.estado === 'inicial' && (
          <div className="empty-state-box" role="status">
            Configura los filtros opcionales y pulsa Consultar para ver el historial.
          </div>
        )}

        {estado.estado === 'cargando' && (
          <div className="empty-state-box" role="status" aria-live="polite">
            Consultando historial de auditoría...
          </div>
        )}

        {estado.estado === 'error' && (
          <div className="alert alert-error" role="alert">
            {mensajeErrorAuditoria(estado.error)}
          </div>
        )}

        {estado.estado === 'lista' &&
          (estado.registros.length === 0 ? (
            <div className="empty-state-box" role="status">
              No hay registros de auditoría para los filtros aplicados.
            </div>
          ) : (
            <div
              className="auditoria-tabla"
              tabIndex={0}
              role="region"
              aria-labelledby="auditoria-caption"
            >
              <table className="data-table" data-testid="tabla-auditoria">
                <caption id="auditoria-caption">
                  Historial de auditoría ({estado.registros.length}{' '}
                  {estado.registros.length === 1 ? 'registro' : 'registros'}). Horas en
                  horario de Santo Domingo.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Fecha y hora (Santo Domingo)</th>
                    <th scope="col">Usuario</th>
                    <th scope="col">Acción</th>
                    <th scope="col">Entidad</th>
                    <th scope="col">Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {estado.registros.map((registro) => {
                    const usuario = usuariosPorId[registro.usuarioId.toLowerCase()]
                    const expandido = Boolean(expandidos[registro.id])
                    const detalleId = `auditoria-detalle-${registro.id}`
                    const accionVisible = etiquetaAccionAuditoria(registro.accion)
                    const entidadVisible = etiquetaEntidadAuditoria(registro.tipoEntidad)

                    return (
                      <Fragment key={registro.id}>
                        <tr>
                          <td data-label="Fecha y hora (Santo Domingo)">
                            <time dateTime={registro.fechaUtc}>
                              {formatearInstanteSantoDomingo(registro.fechaUtc)}
                            </time>
                          </td>
                          <td data-label="Usuario">
                            {usuario ? (
                              <>
                                <span className="auditoria-usuario-nombre">
                                  {usuario.nombre}
                                </span>
                                <span className="auditoria-usuario-correo">
                                  {usuario.correo}
                                </span>
                              </>
                            ) : (
                              <span className="auditoria-usuario-nombre">
                                Usuario registrado
                              </span>
                            )}
                            <code className="auditoria-id">{registro.usuarioId}</code>
                          </td>
                          <td data-label="Acción">
                            <strong>{accionVisible}</strong>
                          </td>
                          <td data-label="Entidad">
                            <span>{entidadVisible}</span>
                            <br />
                            <code className="auditoria-id">{registro.entidadId}</code>
                          </td>
                          <td data-label="Detalle">
                            <button
                              type="button"
                              className="btn-secondary btn-inline btn-sm"
                              aria-expanded={expandido}
                              aria-controls={detalleId}
                              aria-label={`${expandido ? 'Ocultar' : 'Ver'} valores de ${accionVisible} en ${entidadVisible}`}
                              onClick={() => alternarDetalle(registro.id)}
                            >
                              {expandido ? 'Ocultar valores' : 'Ver valores'}
                            </button>
                          </td>
                        </tr>
                        {expandido && (
                          <tr id={detalleId} className="auditoria-detalle-fila">
                            <td colSpan={5}>
                              <dl className="auditoria-detalle-ids">
                                <div>
                                  <dt>ID de registro:</dt>
                                  <dd>
                                    <code>{registro.id}</code>
                                  </dd>
                                </div>
                                <div>
                                  <dt>ID de usuario:</dt>
                                  <dd>
                                    <code>{registro.usuarioId}</code>
                                  </dd>
                                </div>
                                <div>
                                  <dt>ID de entidad:</dt>
                                  <dd>
                                    <code>{registro.entidadId}</code>
                                  </dd>
                                </div>
                              </dl>
                              <div className="auditoria-valores">
                                <div className="auditoria-valor-bloque">
                                  <h3>Valor anterior</h3>
                                  <pre className="auditoria-valor">
                                    {formatearValorAuditoriaTexto(registro.valorAnterior)}
                                  </pre>
                                </div>
                                <div className="auditoria-valor-bloque">
                                  <h3>Valor nuevo</h3>
                                  <pre className="auditoria-valor">
                                    {formatearValorAuditoriaTexto(registro.valorNuevo)}
                                  </pre>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ))}
      </section>
    </div>
  )
}
