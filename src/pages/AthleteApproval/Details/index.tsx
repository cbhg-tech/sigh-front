import dayjs from 'dayjs';
import { useState } from 'react';
import { CgSpinner } from 'react-icons/cg';
import { MdOpenInNew } from 'react-icons/md';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Badge } from '../../../components/Badge';
import { Button } from '../../../components/Inputs/Button';
import { MultineTextfieldBare } from '../../../components/Inputs/MultilineTextfieldBare';
import { useGlobal } from '../../../contexts/global.context';
import { useGetAppovalDetails } from '../../../dataAccess/hooks/athlete/useGetApprovalDetails';
import { useUpdateApprovalStatus } from '../../../dataAccess/hooks/athlete/useUpdateApprovalStatus';
import { Roles } from '../../../enums/Roles';
import { Status } from '../../../enums/Status';
import { DateService } from '../../../services/DateService';
import type { IUserApproval } from '../../../types/UserApproval';

export function ApprovalDetailsPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useGlobal();

  const { data } = useGetAppovalDetails(id);
  const { mutateAsync, isLoading } = useUpdateApprovalStatus();
  const [note, setNote] = useState('');

  const handleApprove = async (isApproved: boolean) => {
    const approvalData = data?.approval;

    if (!approvalData) throw new Error('Approval data not found');

    try {
      if (!isApproved && !note)
        throw new Error('Por favor adicione uma observação');

      let isAllowedToApprove = false;

      switch (user?.role) {
        case Roles.ADMINFEDERACAO:
        case Roles.ADMINCLUBE:
        case Roles.ADMIN:
          isAllowedToApprove = true;
          break;
        default:
          break;
      }

      if (!isAllowedToApprove)
        throw new Error('Você não tem permissão para aprovar');

      switch (user?.role) {
        case Roles.ADMINCLUBE:
          approvalData.teamApproved = isApproved;
          break;
        case Roles.ADMINFEDERACAO:
          approvalData.federationApproved = isApproved;
          break;
        case Roles.ADMIN:
          approvalData.cbhgApproved = isApproved;
          break;
        default:
          throw new Error('Você não tem permissão para aprovar');
      }

      if (isApproved) {
        if (
          approvalData.teamApproved &&
          approvalData.federationApproved &&
          approvalData.cbhgApproved
        )
          approvalData.status = Status.ACTIVE;
      } else {
        approvalData.status = Status.REJECTED;
        approvalData.teamApproved = false;
        approvalData.teamApproved = false;
        approvalData.cbhgApproved = false;
      }

      approvalData.log.push({
        note,
        status: isApproved ? Status.ACTIVE : Status.REJECTED,
        author: user?.role,
        createdAt: new Date(),
      });

      await mutateAsync({ ...approvalData });

      toast.success(
        isApproved
          ? 'Aprovação feita com sucesso'
          : 'Aprovação rejeitada com sucesso',
      );

      navigate('/app/restrito/atletas/aprovacao');
    } catch (error) {
      // @ts-expect-error
      toast.error(error.message);
    }
  };

  const renderDetails = () => {
    if (!data?.user) return <p>Dados do usuário não encontrados</p>;

    const { user } = data;

    if (!user.athleteProfile)
      return (
        <p className="text-light-on-surface-variant">
          Dados do usuário incompletos
        </p>
      );

    const { athleteProfile } = user;
    const { emergencyContact, hospitalData, address } = athleteProfile;

    const { commitmentTerm, medicalCertificate, noc, personalDocument } =
      athleteProfile.documents || {};

    return (
      <>
        <h2 className="text-3xl text-light-on-surface mb-4">Dados pessoais</h2>
        <p className="text-light-on-surface-variant">
          {user.name || ''} - {DateService().format(athleteProfile?.birthDate)}
          <br />
          {user.email || ''}
          <br />
          {user.related?.name || ''}
          <br />
          {athleteProfile?.phone || ''}
          <br />
          {athleteProfile?.country &&
            `Pais de origem: ${athleteProfile?.country}`}
        </p>

        {address && (
          <>
            <h2 className="text-3xl text-light-on-surface my-4">Endereço</h2>
            <p className="text-light-on-surface-variant">
              {address.cep || ''}
              <br />
              {address.street || ''} - {address.number || ''},{' '}
              {address.city || ''}, {address.state || ''},{' '}
              {address.country || ''}
            </p>
          </>
        )}

        {hospitalData && (
          <>
            <h2 className="text-3xl text-light-on-surface my-4">
              Dados hospitalar
            </h2>
            <p className="text-light-on-surface-variant">
              <strong>Tipo sanguíneo: </strong>
              {data?.user.athleteProfile?.hospitalData.bloodType}
              <br />
              <strong>Alergias: </strong>
              {data?.user.athleteProfile?.hospitalData.allergies}
              <br />
              <strong>Doenças crônicas: </strong>
              {data?.user.athleteProfile?.hospitalData.chronicDiseases}
              <br />
              <strong>Medicamentos regulares: </strong>
              {data?.user.athleteProfile?.hospitalData.chronicDiseases}
              <br />
            </p>
          </>
        )}

        {emergencyContact && (
          <>
            <h2 className="text-3xl text-light-on-surface my-4">
              Contato de emergência
            </h2>
            <p className="text-light-on-surface-variant">
              <strong>Nome: </strong>
              {emergencyContact.name}
              <br />
              <strong>Telefone: </strong>
              {emergencyContact.phone}
            </p>
          </>
        )}

        <p className="text-light-on-surface-variant">
          {personalDocument && (
            <>
              <h2 className="text-3xl text-light-on-surface my-4">
                Documentos
              </h2>
              <a
                href={personalDocument}
                target="_blank"
                download
                rel="noreferrer"
                className="flex items-center gap-2"
              >
                <MdOpenInNew size="1.25rem" className="text-light-on-surface" />
                Documento pessoal
              </a>
              <br />
            </>
          )}

          {commitmentTerm && (
            <>
              <a
                href={commitmentTerm}
                target="_blank"
                download
                rel="noreferrer"
                className="flex items-center gap-2"
              >
                <MdOpenInNew size="1.25rem" className="text-light-on-surface" />
                Termo de compromisso
              </a>
              <br />
            </>
          )}

          {medicalCertificate && (
            <>
              <a
                href={medicalCertificate}
                target="_blank"
                download
                rel="noreferrer"
                className="flex items-center gap-2"
              >
                <MdOpenInNew size="1.25rem" className="text-light-on-surface" />
                Certificado médico
              </a>
              <br />
            </>
          )}

          {noc && (
            <a
              href={noc}
              target="_blank"
              download
              rel="noreferrer"
              className="flex items-center gap-2"
            >
              <MdOpenInNew size="1.25rem" className="text-light-on-surface" />
              NOC
            </a>
          )}
        </p>
      </>
    );
  };

  const showApprovalActions =
    (user?.role === Roles.ADMINCLUBE && !data?.approval.teamApproved) ||
    (user?.role === Roles.ADMINFEDERACAO &&
      data?.approval.teamApproved &&
      !data.approval.federationApproved) ||
    (user?.role === Roles.ADMIN &&
      data?.approval.federationApproved &&
      !data.approval.cbhgApproved);

  const renderWaitingPhrase = (data?: IUserApproval) => {
    if (!data) return 'Aguardando a aprovação';
    if (!data?.teamApproved) return 'Aguardando a aprovação do Clube';
    if (!data?.federationApproved) return 'Aguardando a aprovação do Federação';
    if (!data?.cbhgApproved) return 'Aguardando a aprovação do Confederação';
  };

  return (
    <div className="bg-light-surface p-6 rounded-2xl">
      {renderDetails()}

      <h2 className="text-3xl text-light-on-surface my-4">Aprovar ficha?</h2>

      <div className="mb-4">
        <h3 className="text-2xl text-light-on-surface-variant my-4">
          Histórico
        </h3>
        <ul>
          {data?.approval.log && data?.approval.log.length > 0 ? (
            data?.approval.log.map(l => (
              <li
                key={JSON.stringify([l.author, l.createdAt])}
                className="pb-4 border-b border-b-light-outline mb-4"
              >
                <div className="flex gap-2 items-center">
                  <span className="text-light-on-surface-variant">
                    <strong>{l.author}</strong>
                  </span>
                  <Badge
                    type={l.status === Status.ACTIVE ? 'primary' : 'error'}
                  >
                    {l.status === Status.ACTIVE ? 'Aprovado' : 'Reprovado'}
                  </Badge>
                </div>
                <p className="mb-2 text-sm text-light-on-surface-variant">
                  {/* @ts-ignore */}
                  {dayjs(l.createdAt.seconds * 1000).format(
                    'HH:mm - DD/MM/YYYY',
                  )}
                </p>
                <p className="text-light-on-surface-variant">
                  <strong>Observação: </strong> {l.note || 'Sem observação'}
                </p>
              </li>
            ))
          ) : (
            <li>
              <p className="text-light-on-surface-variant">
                Nenhum log registrado ainda
              </p>
            </li>
          )}
        </ul>
      </div>

      {showApprovalActions ? (
        <div className="mt-8">
          <MultineTextfieldBare
            name="note"
            label="Observação"
            hint="Obrigatório (Obrigatório caso rejeitado)"
            onChange={e => setNote(e.target.value)}
            value={note}
          />
          <div className="col-span-1 lg:col-span-3 mt-4">
            <div className="flex flex-col-reverse lg:flex-row gap-2">
              {!isLoading && (
                <>
                  <Button
                    type="button"
                    aditionalClasses="w-auto px-20 text-light-on-surface-variant"
                    label="Voltar"
                    variant="primary-border"
                    onClick={() => navigate('/app/restrito/atletas/aprovacao')}
                  />
                  <Button
                    label="Rejeitar"
                    variant="error"
                    onClick={() => handleApprove(false)}
                  />
                  <Button
                    label="Aprovar"
                    variant="primary"
                    onClick={() => handleApprove(true)}
                  />
                </>
              )}
              {isLoading && (
                <div className="w-full flex justify-center">
                  <div className="flex flex-col items-center gap-4 text-light-on-surface-variant">
                    <CgSpinner size="2rem" className="animate-spin" />
                    <p>Carregando...</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <p className="text-light-on-surface-variant">
          {renderWaitingPhrase(data?.approval)}
        </p>
      )}
    </div>
  );
}
