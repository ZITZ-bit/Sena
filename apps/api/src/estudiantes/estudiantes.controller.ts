import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';

import { EstudiantesService } from './estudiantes.service';

import { CreateEstudianteDto } from './dto/create-estudiante.dto';
import { UpdateEstudianteDto } from './dto/update-estudiante.dto';
import { Roles } from '../auth/roles.decorator';

@Roles('Administrador', 'Programador')
@Controller('estudiantes')
export class EstudiantesController {
  constructor(private readonly estudiantesService: EstudiantesService) {}

  // Registrar estudiante
  @Post()
  create(
    @Body()
    createEstudianteDto: CreateEstudianteDto,
  ) {
    return this.estudiantesService.create(createEstudianteDto);
  }

  // Obtener todos los estudiantes
  @Get()
  findAll() {
    return this.estudiantesService.findAll();
  }

  // Buscar estudiante por ID
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.estudiantesService.findOne(+id);
  }

  // Actualizar estudiante
  @Patch(':id')
  update(
    @Param('id') id: string,

    @Body()
    updateEstudianteDto: UpdateEstudianteDto,
  ) {
    return this.estudiantesService.update(+id, updateEstudianteDto);
  }

  // Eliminar estudiante
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.estudiantesService.remove(+id);
  }
}
