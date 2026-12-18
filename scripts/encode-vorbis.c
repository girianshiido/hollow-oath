// Stereo OGG encoder for FFmpeg installations without libvorbis.
#include <sndfile.h>
#include <stdio.h>
int main(int argc, char **argv) {
  if(argc!=4) return 1;
  SF_INFO fmt={0};
  SNDFILE *source=sf_open(argv[1],SFM_READ,&fmt);
  if(!source || fmt.channels!=2) return 2;
  fmt.format=SF_FORMAT_OGG|SF_FORMAT_VORBIS;
  SNDFILE *dest=sf_open(argv[2],SFM_WRITE,&fmt);
  if(!dest) return 3;
  double q=.54;
  sf_command(dest,SFC_SET_VBR_ENCODING_QUALITY,&q,sizeof(q));
  sf_set_string(dest,SF_STR_TITLE,argv[3]);
  float buf[8192];
  sf_count_t n=0;
  while((n=sf_readf_float(source,buf,4096))>0)
    if(sf_writef_float(dest,buf,n)!=n) return 4;
  sf_close(source);
  return sf_close(dest);
}
