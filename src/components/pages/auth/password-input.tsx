'use client';

import { Eye, EyeOff, Lock } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { Input } from '@/components/ui';

export function PasswordInput(props: Omit<ComponentProps<typeof Input>, 'type' | 'icon' | 'trailing' | 'className'>) {
  const [visible, setVisible] = useState(false);
  const ToggleIcon = visible ? EyeOff : Eye;
  return (
    <Input
      {...props}
      type={visible ? 'text' : 'password'}
      icon={Lock}
      className="[&::-ms-reveal]:hidden"
      trailing={
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          className="grid size-11 place-items-center rounded-full text-ink-3 transition-colors duration-(--duree-micro) hover:text-ink"
        >
          <ToggleIcon className="size-5" aria-hidden />
        </button>
      }
    />
  );
}
