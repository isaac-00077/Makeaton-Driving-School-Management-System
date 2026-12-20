import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, extractApiError } from '../../services/api'
import { scheduleGet, saveLesson, learnerEnrollments, enrollmentDetails } from '../../services/lessons'
import { fetchLearners, fetchLearner } from '../../services/learners'
import { fetchInstructors } from '../../services/instructors'
import { fetchVehicles } from '../../services/vehicles'
import { AssessmentModal } from '../progress/AssessmentModal'

const zone = 'Asia/Kolkata'
const day = value => new Date(value).toLocaleDateString('sv-SE', { timeZone: zone })
const clock = value => new Date(value).toLocaleTimeString('en-GB', { timeZone: zone, hour:'2-digit', minute:'2-digit' })
const range = row => clock(row.start_time) + ' – ' + clock(row.end_time)
const input = 'block w-full rounded-lg border border-slate-300 p-2 text-sm bg-white'
const button = 'rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-40'
const outline = 'rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white hover:bg-slate-50'
const statuses = ['SCHEDULED','IN_PROGRESS','COMPLETED','CANCELLED','CANCELLED_LATE','NO_SHOW']
const name = (rows,id) => rows?.find(r=>r.id===id)
const plate = v => v.name + ' · ' + v.registration_number

function Select({label, value, change, options, empty='Choose…'}) {
  return <label>{label}<select className={input} value={value} onChange={e=>change(e.target.value)}>
    <option value="">{empty}</option>
    {options.map(([id,text])=><option key={id} value={id}>{text}</option>)}
  </select></label>
}

function ErrorLine({query}) {
  return query?.isError && <p role="alert" className="text-sm text-red-700">{extractApiError(query.error)}</p>
}

export function LessonStats() {
  const stats = useQuery({queryKey:['lessons','stats'], queryFn:()=>scheduleGet('/stats'), retry:false})
  if (!stats.data) return <ErrorLine query={stats}/>
  const labels = {
    today: "Today's Lessons",
    upcoming: 'Upcoming Scheduled',
    completed: 'Completed Lessons',
    cancelled: 'Cancelled Lessons',
  }
  return <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
    {Object.entries(stats.data).map(([key,value])=><div key={key} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <p className="text-sm font-medium text-slate-500">{labels[key] ?? `${key} lessons`}</p>
      <p className="mt-1.5 text-3xl font-semibold tracking-tight text-slate-900">{String(value)}</p>
    </div>)}
  </section>
}

function useCourse(enrollment) {
  return useQuery({queryKey:['courses',enrollment?.course_id],enabled:!!enrollment?.course_id,
    queryFn:async()=> (await api.get('/courses/'+enrollment.course_id)).data, retry:false})
}

function Booking({row, date, instructors, vehicles, save, busy}) {
  const [search,setSearch] = useState('')
  const [learner,setLearner] = useState(row?.learner_id || '')
  const [enrollment,setEnrollment] = useState(row?.enrollment_id || '')
  const [when,setWhen] = useState(row ? day(row.start_time) : date)
  const [start,setStart] = useState('')
  const [teacher,setTeacher] = useState('')
  const [car,setCar] = useState('')
  const [origin,setOrigin] = useState('LEARNER')
  const people = useQuery({queryKey:['learners','booking',search], enabled:!row,
    queryFn:()=>fetchLearners({search,status:'ACTIVE',page_size:100})})
  const person = useQuery({queryKey:['learners',learner],enabled:!!learner,queryFn:()=>fetchLearner(learner)})
  const courses = useQuery({queryKey:['enrollments',learner],enabled:!!learner,
    queryFn:()=>learnerEnrollments(learner),retry:false})
  const active = (courses.data || []).filter(e=>e.status==='ACTIVE')
  const e = name(active,enrollment)
  const course = useCourse(e)
  const credits = e ? e.remaining_lessons - e.reserved_lessons : 0
  const enabled = !!e && !!when && (!!row || credits>0)
  const slots = useQuery({queryKey:['lessons','availability',enrollment,when,row?.id],enabled,
    queryFn:()=>scheduleGet('/availability',{date:when,enrollment_id:enrollment,lesson_id:row?.id}),retry:false})
  const slot = slots.data?.find(s=>s.start_time===start)
  const choices = instructors.filter(i=>slot?.instructor_ids.includes(i.id))
  const fleet = vehicles.filter(v=>slot?.vehicle_ids.includes(v.id))
  function reset(value='') { setStart(value); setTeacher(''); setCar('') }
  function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (!enabled || !name(choices,teacher) || !name(fleet,car) || slots.isFetching || !origin) return
    const data = {start_time:start, instructor_id:teacher,vehicle_id:car, origin:undefined, pickup_address:undefined, notes:undefined}
    if (row) data.origin = origin
    else Object.assign(data, {enrollment_id:enrollment, pickup_address:fields.pickup || null,notes:fields.notes || null})
    save({id:row?.id,action:'reschedule',data})
  }
  return <form onSubmit={submit} className="space-y-4">
    {!row && <><label>Find active learner<input className={input} value={search} onChange={ev=>{
      setSearch(ev.target.value); setLearner(''); setEnrollment(''); reset()
    }} placeholder="Name or phone"/></label>
    <Select label="Learner" value={learner} change={id=>{setLearner(id);setEnrollment('');reset()}}
      options={(people.data?.items||[]).map(l=>[l.id,l.full_name+' · '+l.phone])}/>
    <Select label="Active enrollment" value={enrollment} change={id=>{setEnrollment(id);reset()}}
      options={active.map(a=>[a.id,(a.course_name||a.course?.name||a.vehicle_type)+' · '+a.duration_minutes+' min · '+a.id.slice(0,8)])}/>
    {courses.isSuccess && !active.length && <p>No active enrollment.</p>}</>}
    {row && <><p>{person.data?.full_name} · {range(row)} IST</p>
      <Select label="Change requested by" value={origin} change={setOrigin} options={[['LEARNER','Learner'],['SCHOOL','School']]}/>
      <p>Late learner changes require cancellation and a new credit. School changes retain the reservation.</p></>}
    {[people,person,courses,course,slots].map((q,k)=><ErrorLine key={k} query={q}/>)}
    {e && <div className="rounded-lg bg-blue-50 p-3">
      {course.data?.name || e.course_name || e.vehicle_type} · {e.duration_minutes} min · {credits} available credits
      <p>Instructor preference · {person.data?.preferred_instructor_gender || 'ANY'}</p>
      {!row && credits<=0 && <b>No free credits. Booking disabled.</b>}
    </div>}
    <label>Lesson date · IST<input className={input} type="date" min={day(Date.now())} value={when}
      onChange={ev=>{setWhen(ev.target.value);reset()}}/></label>
    {enabled && <><Select label="Available times · IST" value={start} change={reset}
      options={(slots.data||[]).map(s=>[s.start_time,range(s)])}/>
      {slots.isFetching && <p>Checking availability…</p>}
      {slots.data?.length===0 && <p>No matching instructor and vehicle. Try another date.</p>}</>}
    {slot && <div className="grid gap-3 sm:grid-cols-2">
      <Select label="Instructor" value={teacher} change={setTeacher} options={choices.map(i=>[i.id,i.full_name])}/>
      <Select label="Vehicle" value={car} change={setCar} options={fleet.map(v=>[v.id,plate(v)])}/>
    </div>}
    {!row && <><label>Pickup location<input name="pickup" key={person.data?.id} defaultValue={person.data?.pickup_address || ''} className={input}/></label>
      <label>Notes<textarea name="notes" className={input}/></label></>}
    <button className={button} disabled={busy || !enabled || !name(choices,teacher) || !name(fleet,car) || slots.isFetching || !origin}>
      {row?'Save changes':'Confirm booking'}</button>
  </form>
}

function Details({row,act,busy}) {
  const person = useQuery({queryKey:['learners',row.learner_id],queryFn:()=>fetchLearner(row.learner_id)})
  const enrollment = useQuery({queryKey:['enrollments','detail',row.enrollment_id],queryFn:()=>enrollmentDetails(row.enrollment_id)})
  const course = useCourse(enrollment.data)
  const started = Date.parse(row.start_time)<=Date.now()
  return <div className="space-y-3">
    <b>{person.data?.full_name} · {course.data?.name || enrollment.data?.course_name}</b>
    <p>Enrollment {row.enrollment_id}</p>
    <p>{day(row.start_time)} · {range(row)} IST · {row.status} · {row.attendance_status}</p>
    <p>{row.pickup_address}</p><p>{row.notes}</p>
    {row.cancelled_by && <p>{row.cancelled_by} cancellation · {row.cancellation_reason}</p>}
    {row.actual_duration_minutes && <p>{row.actual_duration_minutes} minutes recorded</p>}
    {[person,enrollment,course].map((q,k)=><ErrorLine query={q} key={k}/>)}
    <div className="flex flex-wrap gap-2">
      {row.status==='SCHEDULED' && <>
        <button className={outline} onClick={()=>act('reschedule')}>Reschedule</button>
        <button className={outline} onClick={()=>act('cancel')}>Cancel lesson</button>
        {started && <><button className={button} onClick={()=>act('start')}>Start · present</button>
          <button className={outline} onClick={()=>act('no-show')}>No-show</button></>}
      </>}
      {row.status==='IN_PROGRESS' && <button className={button} disabled={busy} onClick={()=>act('complete')}>Complete</button>}
      {row.status==='COMPLETED' && <button className={outline} onClick={()=>act('assessment')}>Add / Edit Assessment</button>}
    </div>
  </div>
}

function Confirm({action,row,save,busy}) {
  const cancel = action==='cancel'
  function submit(ev) {
    ev.preventDefault()
    const data = Object.fromEntries(new FormData(ev.currentTarget))
    if (!data.actual_duration_minutes) delete data.actual_duration_minutes
    if (!data.notes) delete data.notes
    save({id:row.id,action,data})
  }
  return <form className="space-y-4" onSubmit={submit}>
    <p>{day(row.start_time)} · {range(row)} IST</p>
    {cancel ? <>
      <label>Requested by<select className={input} name="origin"><option value="LEARNER">Learner</option><option value="SCHOOL">School</option></select></label>
      <p>Learner cancellations with less than three hours of notice use a credit. School cancellations release it.</p>
      <label>Reason<input required className={input} name="reason"/></label>
    </> : <>
      {action==='complete' && <label>Actual minutes<input type="number" name="actual_duration_minutes" className={input} min="1" max="1440"/></label>}
      <label>Lesson notes<textarea className={input} name="notes" defaultValue={row.notes}/></label>
    </>}
    <button disabled={busy} className={button}>Confirm {action}</button>
  </form>
}

function Row({row,open,instructors,vehicles}) {
  const learner = useQuery({queryKey:['learners',row.learner_id],queryFn:()=>fetchLearner(row.learner_id)})
  return <button onClick={()=>open(row)} className="grid w-full gap-2 border-t border-slate-100 p-3 text-left text-sm hover:bg-blue-50 sm:grid-cols-4">
    <span>{day(row.start_time)}<b className="block text-blue-700">{range(row)} IST</b></span>
    <span>{learner.data?.full_name || row.learner_id}</span>
    <span>{name(instructors,row.instructor_id)?.full_name}<br/>{name(vehicles,row.vehicle_id)?.registration_number}</span>
    <span>{row.status}<small className="block">{row.attendance_status}</small></span>
  </button>
}

export function Scheduling() {
  const client = useQueryClient()
  const [date,setDate] = useState(day(Date.now()))
  const [view,setView] = useState('Day')
  const [filters,setFilters] = useState({})
  const [page,setPage] = useState(1)
  const [dialog,setDialog] = useState(null)
  const [assessmentLesson,setAssessmentLesson] = useState(null)
  const instructors = useQuery({queryKey:['instructors','schedule'],queryFn:()=>fetchInstructors()})
  const vehicles = useQuery({queryKey:['vehicles','schedule'],queryFn:()=>fetchVehicles()})
  const resources = {instructors:instructors.data||[],vehicles:vehicles.data||[]}
  const impacted = useQuery({queryKey:['lessons','impacted'],queryFn:()=>scheduleGet('/impacted'),retry:false})
  const params = {...filters,date_from:date,page,page_size:30,upcoming:false,date_to:undefined}
  if (view==='Upcoming') Object.assign(params,{upcoming:true,status:'SCHEDULED'})
  else params.date_to = view==='Day'?date:day(Date.parse(date+'T00:00:00+05:30')+6*86400000)
  const list = useQuery({queryKey:['lessons',params],queryFn:()=>scheduleGet('',params),retry:false})
  const invalidateRelated = () => {
    client.invalidateQueries({queryKey:['lessons']})
    client.invalidateQueries({queryKey:['enrollments']})
    client.invalidateQueries({queryKey:['enrollment']})
    client.invalidateQueries({queryKey:['enrollment-transactions']})
    client.invalidateQueries({queryKey:['learner-enrollments']})
    client.invalidateQueries({queryKey:['dashboard-summary']})
  }
  const mutation = useMutation({mutationFn:saveLesson,
    onSuccess:(lesson, request)=>{
      if (!request.id || request.action==='reschedule') {
        setDate(day(lesson.start_time))
        setView('Day')
        setPage(1)
        setFilters({})
      }
      toast.success('Lesson saved.')
      setDialog(null)
      invalidateRelated()
    },
    onError:error=>{
      toast.error(extractApiError(error))
      invalidateRelated()
    }})
  function filter(key) {
    return value=>{setFilters({...filters,[key]:value||undefined});setPage(1)}
  }
  function open(row) { setDialog({row,action:'Details'}) }
  const row = dialog?.row
  const action = dialog?.action
  const car = name(resources.vehicles,row?.vehicle_id)
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-semibold">Lesson calendar</h2><p className="text-sm text-slate-500">Pune · All times in IST</p></div>
      <button className={button} disabled={list.isError} onClick={()=>setDialog({action:'Book lesson'})}>Book Lesson</button>
    </header>
    {impacted.data?.length>0 && <section className="rounded-xl bg-amber-50 p-4">
      <h3 className="font-semibold">Resource unavailable · select a lesson to replace or cancel</h3>
      {impacted.data.map(r=><Row key={r.id} row={r} open={open} {...resources}/>)}
    </section>}
    <div className="flex gap-2">{['Day','Week','Upcoming'].map(v=>
      <button key={v} className={view===v?button:outline} onClick={()=>{setView(v);setPage(1)}}>{v}</button>)}</div>
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <label>From date<input className={input} type="date" value={date} onChange={ev=>{if(ev.target.value)setDate(ev.target.value);setPage(1)}}/></label>
        <Select label="Instructor" value={filters.instructor_id||''} change={filter('instructor_id')} empty="All instructors" options={resources.instructors.map(i=>[i.id,i.full_name])}/>
        <Select label="Vehicle" value={filters.vehicle_id||''} change={filter('vehicle_id')} empty="All vehicles" options={resources.vehicles.map(v=>[v.id,plate(v)])}/>
        {view!=='Upcoming' && <Select label="Status" value={filters.status||''} change={filter('status')} empty="All statuses" options={statuses.map(s=>[s,s])}/>}
      </div>
      {[list,instructors,vehicles,...(list.isError ? [] : [impacted])].map((q,k)=><ErrorLine key={k} query={q}/>)}
      {list.isLoading && <p>Loading calendar…</p>}
      {list.data?.total===0 && <p className="py-8 text-center text-slate-500">No lessons for this selection.</p>}
      {list.data?.items.map(r=><Row key={r.id} row={r} open={open} {...resources}/>)}
      {list.data?.total>30 && <div className="flex justify-between">
        <button disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button>
        <span>Page {page}</span><button disabled={page*30>=list.data.total} onClick={()=>setPage(page+1)}>Next</button></div>}
    </section>
    {dialog && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4">
      <section role="dialog" aria-modal="true" aria-label={action} className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-auto rounded-2xl bg-white p-6 text-sm shadow-xl">
        <header className="flex items-center justify-between"><h2 className="text-lg font-semibold capitalize">{action}</h2>
          <button disabled={mutation.isPending} className={outline} onClick={()=>setDialog(null)}>Close</button></header>
        {row && <p>{name(resources.instructors,row.instructor_id)?.full_name} · {car && plate(car)}</p>}
        {action==='Details' ? <Details row={row} busy={mutation.isPending} act={action=>{
          if (action==='assessment') { setAssessmentLesson(row); setDialog(null) }
          else setDialog({row,action})
        }}/> :
          ['Book lesson','reschedule'].includes(action) ?
          <Booking row={row} date={date} {...resources} save={mutation.mutate} busy={mutation.isPending}/> :
          <Confirm action={action} row={row} save={mutation.mutate} busy={mutation.isPending}/>}
      </section>
    </div>}
    <AssessmentModal
      open={Boolean(assessmentLesson)}
      onClose={()=>setAssessmentLesson(null)}
      lesson={assessmentLesson}
      vehicleType={car?.vehicle_type || 'CAR'}
    />
  </div>
}
