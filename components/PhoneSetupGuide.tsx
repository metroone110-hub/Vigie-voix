'use client';

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { CameraZone } from '@/lib/types';

interface PhoneSetupGuideProps {
  cameras: CameraZone[];
  onAddCamera: (camera: Omit<CameraZone, 'id'>) => void;
  onDeleteCamera: (id: string) => void;
  onGoToMonitor: () => void;
}

export default function PhoneSetupGuide({
  cameras,
  onAddCamera,
  onDeleteCamera,
  onGoToMonitor,
}: PhoneSetupGuideProps) {
  const [camName, setCamName] = useState('');
  const [camLocation, setCamLocation] = useState('');
  const [camChannel, setCamChannel] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = camName.trim();
    if (!cleanName) {
      setFormError('Donnez un nom simple à la caméra (ex. Terrasse est).');
      return;
    }

    onAddCamera({
      name: cleanName,
      locationHint: camLocation.trim() || 'Zone surveillée',
      hikChannel: camChannel.trim() || `Canal ${cameras.length + 1}`,
    });

    setCamName('');
    setCamLocation('');
    setCamChannel('');
    setFormError(null);
  };

  return (
    <div className="space-y-10">
      <div className="max-w-3xl space-y-2">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
          Connecter Hik-Connect avec seulement votre téléphone
        </h1>
        <p className="text-[15px] text-[#4B5563] leading-relaxed">
          Hik-Connect ne laisse pas un site web lire directement son flux vidéo cloud sans passerelle technique. Voici les trois méthodes simples et réelles qui fonctionnent dès maintenant avec votre téléphone seul.
        </p>
      </div>

      {/* 3 Honest Phone-Only Methods */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-[#E5E7EB] pt-8">
        <article className="space-y-2.5">
          <p className="text-xs font-semibold text-[#0F4C81]">Méthode 1 · La plus simple</p>
          <h2 className="text-lg font-bold text-[#111827]">
            Capture depuis Hik-Connect
          </h2>
          <ol className="space-y-2 text-sm text-[#374151] leading-relaxed list-decimal list-inside">
            <li>Ouvrez la notification ou le direct dans l’app Hik-Connect.</li>
            <li>Faites une capture d’écran (bouton caméra de l’app ou capture téléphone).</li>
            <li>Revenez dans l’onglet Analyser, choisissez Importer et sélectionnez l’image.</li>
            <li>L’IA annonce à voix haute qui est là et si quelque chose semble suspect.</li>
          </ol>
        </article>

        <article className="space-y-2.5">
          <p className="text-xs font-semibold text-[#0F4C81]">Méthode 2 · En continu</p>
          <h2 className="text-lg font-bold text-[#111827]">
            Mode Sentinelle (ancien téléphone)
          </h2>
          <ol className="space-y-2 text-sm text-[#374151] leading-relaxed list-decimal list-inside">
            <li>Utilisez un deuxième téléphone posé en face d’une entrée ou devant une tablette affichant Hik-Connect.</li>
            <li>Ouvrez Vigie Voix puis l’onglet Caméra.</li>
            <li>Activez « Veille automatique sur mouvement ».</li>
            <li>Le téléphone analyse uniquement quand ça bouge et parle immédiatement.</li>
          </ol>
        </article>

        <article className="space-y-2.5">
          <p className="text-xs font-semibold text-[#0F4C81]">Méthode 3 · Réglage Hik-Connect</p>
          <h2 className="text-lg font-bold text-[#111827]">
            Filtrer les fausses alertes
          </h2>
          <ol className="space-y-2 text-sm text-[#374151] leading-relaxed list-decimal list-inside">
            <li>Dans Hik-Connect, touchez les trois points de votre caméra puis Paramètres.</li>
            <li>Activez Détection de mouvement et choisissez « Humain / Véhicule » si votre caméra le propose.</li>
            <li>Activez les notifications push pour recevoir instantanément la miniature sur votre écran.</li>
          </ol>
        </article>
      </section>

      {/* Honest note about full automation */}
      <section className="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-2">
        <h2 className="text-base font-bold text-[#111827]">
          À propos de la connexion directe sans toucher au téléphone
        </h2>
        <p className="text-sm text-[#4B5563] leading-relaxed max-w-3xl">
          Pour que l’IA lise automatiquement le flux vidéo de vos caméras Hikvision même téléphone verrouillé, il faut un petit relais local (RTSP / NVR ou mini-boîtier sur votre Wi-Fi) qui envoie une image toutes les quelques secondes à l’API. Avec un téléphone seul, l’import de capture et le mode Caméra / Partage d’écran fonctionnent sans installer aucun serveur.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onGoToMonitor}
            className="text-sm font-semibold text-[#0F4C81] hover:text-[#0C3D68] underline underline-offset-4"
          >
            Retourner sur l’écran d’analyse
          </button>
        </div>
      </section>

      {/* Manage user's Hik-Connect cameras */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start pt-2">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-[#111827]">
            Ajouter une de vos caméras
          </h2>

          <div className="space-y-1.5">
            <label
              htmlFor="cam-name"
              className="text-xs font-semibold text-[#374151] block"
            >
              Nom de la caméra
            </label>
            <input
              id="cam-name"
              type="text"
              value={camName}
              onChange={(e) => setCamName(e.target.value)}
              placeholder="Ex. Terrasse est, Couloir, Balcon"
              className="w-full h-11 px-3.5 text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81] focus:border-[#0F4C81]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="cam-location"
              className="text-xs font-semibold text-[#374151] block"
            >
              Repère (facultatif)
            </label>
            <input
              id="cam-location"
              type="text"
              value={camLocation}
              onChange={(e) => setCamLocation(e.target.value)}
              placeholder="Ex. Angle du portail et boîte aux lettres"
              className="w-full h-11 px-3.5 text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81] focus:border-[#0F4C81]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="cam-channel"
              className="text-xs font-semibold text-[#374151] block"
            >
              Canal Hik-Connect (facultatif)
            </label>
            <input
              id="cam-channel"
              type="text"
              value={camChannel}
              onChange={(e) => setCamChannel(e.target.value)}
              placeholder="Ex. Canal 5 · Extérieur"
              className="w-full h-11 px-3.5 text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81] focus:border-[#0F4C81]"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {formError}
            </p>
          )}

          <button
            type="submit"
            className="w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0C3D68] active:scale-[0.99] rounded-xl transition-all"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Ajouter la caméra</span>
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          <p className="text-xs font-semibold text-[#6B7280] tabular-nums">
            Vos zones Hik-Connect ({cameras.length})
          </p>

          <ul className="divide-y divide-[#E5E7EB] bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden">
            {cameras.map((cam) => (
              <li
                key={cam.id}
                className="p-4 sm:p-5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#111827] truncate">
                    {cam.name}
                  </p>
                  <p className="text-xs text-[#6B7280] truncate">
                    {cam.hikChannel} · {cam.locationHint}
                  </p>
                </div>

                {cameras.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteCamera(cam.id)}
                    aria-label={`Supprimer la caméra ${cam.name}`}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
