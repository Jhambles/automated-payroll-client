import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Layout from '../../components/Layout'
import {
  getPayrollEmployees,
  generatePayroll,
  approvePayroll
} from '../../services/payrollService'
import { getUser } from '../../services/authService'
import MultiSelectDropdown from '../../components/MultiSelectDropdown'

export default function PayrollList() {

  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)

  const [selected, setSelected] = useState([])

  const [search, setSearch] = useState('')

  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')

  const [refresh, setRefresh] = useState(0)

  // Multi-select filters
  const [filterStatuses, setFilterStatuses] = useState([])
  const [filterDeptIds, setFilterDeptIds] = useState([])
  const [filterPositionIds, setFilterPositionIds] = useState([])

  const navigate = useNavigate()

  const user = getUser()

  const isSuperAdmin =
    user?.systemRole === 'SUPER_ADMIN'

  const isEmployee =
    user?.systemRole === 'EMPLOYEE'


  // Load payroll employees
  useEffect(() => {

    let cancelled = false

    const load = async () => {

      setLoading(true)

      try {

        const res = await getPayrollEmployees()

        if (!cancelled) {
          setEmployees(res.data)
        }

      } catch (err) {

        console.error(err)

      } finally {

        if (!cancelled) {
          setLoading(false)
        }

      }
    }

    load()

    return () => {
      cancelled = true
    }

  }, [refresh])


  // Filtering
  const filtered = employees.filter(e => {

    const matchSearch =
      `${e.firstName} ${e.lastName} ${e.employeeId}`
        .toLowerCase()
        .includes(search.toLowerCase())


    const matchStatus =
      filterStatuses.length === 0 ||
      filterStatuses.includes(e.payrollStatus)


    const matchDept =
      filterDeptIds.length === 0 ||
      filterDeptIds.includes(
        e.position?.department?.departmentId
      )


    const matchPosition =
      filterPositionIds.length === 0 ||
      filterPositionIds.includes(
        e.position?.positionId
      )


    return (
      matchSearch &&
      matchStatus &&
      matchDept &&
      matchPosition
    )

  })


  const toggleSelect = id => {

    setSelected(prev =>
      prev.includes(id)
        ? prev.filter(x => x !== id)
        : [...prev, id]
    )

  }


  const toggleAll = () => {

    setSelected(
      selected.length === filtered.length
        ? []
        : filtered.map(e => e.employeeId)
    )

  }


  const handleAction = async () => {

    if (selected.length === 0) {

      setError('Select at least one employee.')

      return
    }


    setError('')


    try {

      if (isSuperAdmin) {

        await approvePayroll(selected)

        setSuccess(
          `${selected.length} payroll(s) approved.`
        )

      } else {

        await generatePayroll(selected)

        setSuccess(
          `${selected.length} payroll(s) generated.`
        )

      }


      setSelected([])

      setRefresh(r => r + 1)


    } catch (err) {

      setError(
        err.response?.data?.message ||
        'Action failed.'
      )

    }

  }


  const statusBadge = status => ({

    APPROVED:
      'bg-green-100 text-green-700',

    GENERATED:
      'bg-yellow-100 text-yellow-700',

    PENDING:
      'bg-gray-100 text-gray-500'

  }[status] ?? 'bg-gray-100 text-gray-500')


  const getWeekDates = () => {

    const today = new Date()

    const day = today.getDay()

    const daysToWed =
      (day - 3 + 7) % 7


    const wed =
      new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - daysToWed
      )


    const tue =
      new Date(
        wed.getFullYear(),
        wed.getMonth(),
        wed.getDate() + 6
      )


    const fmt = d =>
      `${d.getFullYear()}-${String(
        d.getMonth() + 1
      ).padStart(2,'0')}-${String(
        d.getDate()
      ).padStart(2,'0')}`


    return {
      weekStart: fmt(wed),
      weekEnd: fmt(tue)
    }

  }



  // Employee view
  if (isEmployee) {

    return (

      <Layout>

        <div className="flex justify-between items-center mb-6">

          <h2 className="text-2xl font-semibold text-blue-600">
            My Paychecks
          </h2>

        </div>


        <div className="mb-4 flex gap-3 flex-wrap items-center">

          <MultiSelectDropdown
            label="Status"
            options={[
              {
                value:'PENDING',
                label:'Pending'
              },
              {
                value:'GENERATED',
                label:'Generated'
              },
              {
                value:'APPROVED',
                label:'Approved'
              }
            ]}
            selected={filterStatuses}
            onChange={setFilterStatuses}
            getKey={o => o.value}
            getLabel={o => o.label}
          />


          <span className="text-xs text-gray-400 ml-auto">

            {filtered.length}
            {' '}
            record
            {filtered.length !== 1 ? 's' : ''}

          </span>


        </div>



        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">

          {
            loading ?

            (
              <div className="text-center text-gray-400 py-12">
                Loading...
              </div>
            )

            :

            (

              <table className="w-full text-sm">

                <thead className="bg-blue-600 text-white">

                  <tr>

                    <th className="px-6 py-3 text-center">
                      Period
                    </th>

                    <th className="px-6 py-3 text-center">
                      Status
                    </th>

                    <th className="px-6 py-3 text-center">
                      Action
                    </th>

                  </tr>

                </thead>


                <tbody>

                  {
                    filtered.map(emp => {

                      const {
                        weekStart,
                        weekEnd
                      } = getWeekDates()


                      return (

                        <tr key={emp.employeeId}
                          className="border-t border-gray-100">

                          <td className="px-6 py-3 text-center">
                            {weekStart} — {weekEnd}
                          </td>


                          <td className="px-6 py-3 text-center">

                            <span className={`px-2 py-1 rounded text-xs font-semibold ${statusBadge(emp.payrollStatus)}`}>

                              {emp.payrollStatus || 'PENDING'}

                            </span>

                          </td>


                          <td className="px-6 py-3 text-center">

                            <button
                              onClick={() =>
                                navigate(
                                  `/payroll/payslip/${emp.employeeId}?weekStart=${weekStart}&weekEnd=${weekEnd}`
                                )
                              }
                              className="bg-blue-600 text-white text-xs px-3 py-1.5 rounded-lg"
                            >

                              View Payslip

                            </button>

                          </td>

                        </tr>

                      )

                    })
                  }

                </tbody>

              </table>

            )
          }

        </div>


      </Layout>

    )

  }
  // Admin / Clerk view
  return (

    <Layout>

      <div className="flex justify-between items-center mb-6">

        <h2 className="text-2xl font-semibold text-blue-600">
          Payroll
        </h2>


        {
          selected.length > 0 && (

            <button
              onClick={handleAction}
              className={`
                text-white text-sm font-medium px-4 py-2 rounded-lg
                flex items-center gap-2 transition
                ${
                  isSuperAdmin
                  ? 'bg-green-600 hover:bg-green-700'
                  : 'bg-yellow-500 hover:bg-yellow-600'
                }
              `}
            >

              <i
                className={`bi ${
                  isSuperAdmin
                  ? 'bi-check-circle'
                  : 'bi-play-circle'
                }`}
              ></i>


              {
                isSuperAdmin
                ? `Approve (${selected.length})`
                : `Generate (${selected.length})`
              }


            </button>

          )
        }

      </div>



      {
        success && (

          <div className="mb-4 bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg flex justify-between">

            {success}

            <button onClick={() => setSuccess('')}>
              ✕
            </button>

          </div>

        )
      }



      {
        error && (

          <div className="mb-4 bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg flex justify-between">

            {error}

            <button onClick={() => setError('')}>
              ✕
            </button>

          </div>

        )
      }



      {/* Filters */}

      <div className="flex gap-3 mb-4 flex-wrap">


        <div className="relative">

          <i className="bi bi-search absolute left-3 top-2.5 text-gray-400 text-sm"></i>


          <input

            value={search}

            onChange={e => setSearch(e.target.value)}

            placeholder="Search by name or ID"

            className="
              pl-9 pr-4 py-2
              border border-gray-200
              rounded-lg text-sm w-56
              focus:outline-none
              focus:ring-2 focus:ring-blue-300
            "

          />

        </div>



        <MultiSelectDropdown

          label="Status"

          options={[
            {
              value:'PENDING',
              label:'Pending'
            },
            {
              value:'GENERATED',
              label:'Generated'
            },
            {
              value:'APPROVED',
              label:'Approved'
            }
          ]}

          selected={filterStatuses}

          onChange={setFilterStatuses}

          getKey={o => o.value}

          getLabel={o => o.label}

        />



        <MultiSelectDropdown

          label="Department"

          options={[
            ...new Map(

              employees

                .filter(e => e.position?.department)

                .map(e => [

                  e.position.department.departmentId,

                  e.position.department

                ])

            ).values()

          ]}


          selected={filterDeptIds}


          onChange={ids => {

            setFilterDeptIds(ids)

            setFilterPositionIds([])

          }}


          getKey={d => d.departmentId}

          getLabel={d => d.name}


        />




        <MultiSelectDropdown

          label="Position"


          options={[
            ...new Map(

              employees

                .filter(e =>

                  filterDeptIds.length === 0 ||

                  filterDeptIds.includes(
                    e.position?.department?.departmentId
                  )

                )

                .filter(e => e.position)

                .map(e => [

                  e.position.positionId,

                  e.position

                ])

            ).values()

          ]}


          selected={filterPositionIds}


          onChange={setFilterPositionIds}


          getKey={p => p.positionId}


          getLabel={p => p.title}


        />


      </div>





      {/* Payroll Table */}

      <div className="
        bg-white rounded-xl
        border border-gray-200
        shadow-sm overflow-x-auto
      ">


        {
          loading ?

          (

            <div className="text-center text-gray-400 py-12">

              Loading...

            </div>

          )


          :


          (

            <table className="w-full text-sm min-w-max">


              <thead className="bg-blue-600 text-white">

                <tr>


                  <th className="px-4 py-3">

                    <input

                      type="checkbox"

                      checked={
                        selected.length === filtered.length &&
                        filtered.length > 0
                      }

                      onChange={toggleAll}

                      className="w-4 h-4"

                    />

                  </th>



                  <th className="px-4 py-3 text-center">
                    Employee
                  </th>


                  <th className="px-4 py-3 text-center">
                    Position
                  </th>


                  <th className="px-4 py-3 text-center">
                    Department
                  </th>


                  <th className="px-4 py-3 text-center">
                    Status
                  </th>


                  <th className="px-4 py-3 text-center">
                    Action
                  </th>


                </tr>

              </thead>




              <tbody>


                {
                  filtered.map(emp => {


                    const {
                      weekStart,
                      weekEnd
                    } = getWeekDates()



                    return (

                      <tr

                        key={emp.employeeId}

                        className="
                          border-t border-gray-100
                          hover:bg-blue-50
                        "

                      >


                        <td className="px-4 py-3 text-center">


                          <input

                            type="checkbox"

                            checked={
                              selected.includes(emp.employeeId)
                            }

                            onChange={() =>
                              toggleSelect(emp.employeeId)
                            }

                            className="w-4 h-4"

                          />


                        </td>




                        <td className="px-4 py-3 text-center">


                          <div className="
                            inline-flex items-center gap-3
                            text-left
                          ">


                            <div className="
                              w-9 h-9
                              bg-blue-600
                              rounded-full
                              flex items-center
                              justify-center
                              text-white
                              text-xs font-bold
                            ">

                              {emp.firstName?.[0]}
                              {emp.lastName?.[0]}


                            </div>



                            <div>


                              <p className="font-medium text-gray-800">

                                {emp.firstName} {emp.lastName}

                              </p>


                              <p className="text-xs text-gray-400">

                                {emp.email}

                              </p>


                            </div>


                          </div>


                        </td>





                        <td className="px-4 py-3 text-center">

                          {
                            emp.position?.title || '—'
                          }

                        </td>



                        <td className="px-4 py-3 text-center">

                          {
                            emp.position?.department?.name || '—'
                          }

                        </td>




                        <td className="px-4 py-3 text-center">


                          <span
                            className={`
                              px-2 py-1 rounded
                              text-xs font-semibold
                              ${statusBadge(emp.payrollStatus)}
                            `}
                          >

                            {
                              emp.payrollStatus || 'PENDING'
                            }

                          </span>


                        </td>





                        <td className="px-4 py-3 text-center">


                          <button

                            onClick={() =>
                              navigate(
                                `/payroll/payslip/${emp.employeeId}?weekStart=${weekStart}&weekEnd=${weekEnd}`
                              )
                            }


                            className="
                              bg-blue-600
                              hover:bg-blue-700
                              text-white
                              text-xs
                              px-3 py-1.5
                              rounded-lg
                            "

                          >

                            Payslip


                          </button>


                        </td>



                      </tr>

                    )

                  })
                }




                {
                  filtered.length === 0 && (

                    <tr>

                      <td
                        colSpan={6}
                        className="
                          text-center
                          text-gray-400
                          italic
                          py-10
                        "
                      >

                        No employees found.

                      </td>


                    </tr>

                  )
                }


              </tbody>


            </table>

          )

        }


      </div>


    </Layout>

  )

}
