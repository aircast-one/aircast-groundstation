import { Module } from '../Module';
import { PacketRadioSection } from './PacketRadioSection';

export const module = Module({
  name: 'packetradio',
  pages: [{ page: 'Packet Radio', after: 'MAVLink', title: 'Packet Radio', group: 'Transmission', icon: 'ic_wifi', inline: false }],
  headers: new Map([['Packet Radio', PacketRadioSection]]),
});
