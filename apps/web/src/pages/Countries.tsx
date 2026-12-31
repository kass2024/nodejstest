import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { EvidenceBadge } from '../components/EvidenceThread';
import { api } from '../lib/api';
import { Panel, Empty, ErrorBox, Loading, Table } from '../components/ui';

interface CountryRow { country_code: string | null; country: string | null; universities: number; programs: number; tuition_known: number }

export default function Countries() {
  const countries = useQuery({ queryKey: ['mis-countries'], queryFn: () => api<CountryRow[]>('/mis/countries') });
  const missing = <EvidenceBadge state="missing" label="Missing" />;
  return (
    <Panel>
      {countries.isLoading ? <Loading rows={6} /> : countries.isError ? <ErrorBox message={(countries.error as Error).message} /> : !countries.data?.length ? <Empty title="No countries yet. Synchronize the MIS catalogue first." /> : (
        <Table>
          <thead><tr><th>Country</th><th>Universities</th><th>Active programs</th><th>Programs with tuition</th><th>Immigration and work</th></tr></thead>
          <tbody>
            {countries.data.map((r) => (
              <tr key={r.country_code ?? r.country ?? 'none'}><td className="font-semibold">{r.country ?? r.country_code ?? 'Country not recorded'}</td><td>{r.universities.toLocaleString()}</td><td>{r.programs.toLocaleString()}</td>
                <td>{r.tuition_known > 0 ? r.tuition_known.toLocaleString() : missing}</td><td>{missing}</td></tr>
            ))}
          </tbody>
        </Table>
      )}
      <p className="text-xs muted mt-3">Academic and immigration eligibility are separate. Immigration information needs a current official government source.</p>
    </Panel>
  );
}
