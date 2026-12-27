import { Module } from '../Module';
import { FLASHER_PAGE, FlasherScreen } from './FlasherScreen';

export const module = Module({
  name: 'flasher',
  pages: [{ page: FLASHER_PAGE, after: 'Firmware Upgrade', title: FLASHER_PAGE, group: 'General', icon: 'ic_usb', inline: false }],
  screens: [
    {
      page: FLASHER_PAGE,
      summary: 'Set up an SD card for a new drone',
      keywords: 'sd card, image, flash, aircast os, wifi, hostname, ssh, tailscale',
      newDrone: 'New drone? Flash an Aircast card',
      Screen: FlasherScreen,
    },
  ],
});
